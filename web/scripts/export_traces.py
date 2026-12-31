"""Record what the retriever does with every eval question, for the web app.

Runs the project's own retrieval code (src/), so the site shows real scores.
Answers and grades are read from eval/, so no LLM is called and no AWS
credentials are needed. Run from the project root, after any change to the
corpus, chunking, retrieval or evals:

    python web/scripts/export_traces.py
"""
import json
import re
import sys
from pathlib import Path

import numpy as np
from sklearn.manifold import TSNE

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "src"))

from chunker import ARTICLE_DELIM, Chunker
from constants import CHUNK_TOKENS, RERANK_CANDIDATES, K
from RagCall import RagCall

CORPUS = ROOT / "corpus/corpus_beyond_july_2024.txt"
SEARCH_RESULTS = 10  # shown for each of the two searches
DATA = ROOT / "web/data"
TRACES = ROOT / "web/public/traces"

# File name in eval/comparison -> how the site names it, and the measured cost
# per 1,000 questions from the readme.
MODELS = [
    ("haiku-4.5", "Claude Haiku 4.5", 1.65),
    ("nova-2-lite", "Nova 2 Lite", 0.46),
    ("nova-micro", "Nova Micro", 0.04),
    ("granite-4.2-3b", "Granite 4.2 3B", 0),
]


class Retriever(RagCall):
    """RagCall without the language model, which the export never calls."""

    def _load_llm(self):
        self.provider = None

    def trace(self, question: str) -> tuple[list[dict], dict]:
        """The shortlisted chunks in reranked order, with each one's rank at
        every stage, and the best results of each search on its own. Follows
        RagCall._search."""
        query = self.sentence_model.encode(question, normalize_embeddings=True)
        semantic = self.embeddings @ query
        keyword = self.keyword_index.scores(question)
        fused = self._merge_rankings([semantic, keyword])

        def ranks(scores):
            return np.argsort(np.argsort(-scores)) + 1

        semantic_rank, keyword_rank = ranks(semantic), ranks(keyword)
        fused_rank = {int(index): n for n, index in enumerate(fused, start=1)}

        searches = {
            name: [[int(index), round(float(scores[index]), 3), fused_rank[int(index)]]
                   for index in np.argsort(-scores)[:SEARCH_RESULTS]]
            for name, scores in (("semantic", semantic), ("keyword", keyword))
        }
        return [
            {
                "chunk": index,
                "semantic": [int(semantic_rank[index]), round(float(semantic[index]), 3)],
                "keyword": [int(keyword_rank[index]), round(float(keyword[index]), 2)],
                "fused": fused_rank[index],
                "rerank": [position, round(score, 2)],
            }
            for position, (index, score, _) in enumerate(
                self._rag_results(question, k=RERANK_CANDIDATES), start=1)
        ], searches


def load(path: str):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def save(path: Path, value) -> None:
    path.write_text(
        json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8")


def normalize(text: str) -> str:
    return " ".join(text.split())


def section_of(chunk: str, title: str) -> str:
    """The section a chunk came from, read from the label Chunker gave it."""
    lines = chunk.strip().split("\n")
    first = lines[0].removeprefix("# ")
    if first == title and len(lines) > 1:
        rest = [line for line in lines[1:] if line.strip()]
        first = rest[0] if rest else ""
    first = first.removeprefix(f"{title} > ")
    if match := re.match(r"^(.+?) ==$", first):
        return match.group(1)
    if match := re.match(r"^={3,4} (.+?) ={3,4}$", first):
        return match.group(1)
    is_label = len(first) < 120 and not first.rstrip().endswith((".", ":", '"'))
    return first if is_label else "Introduction"


def main() -> None:
    rag = Retriever(str(CORPUS))

    # Chunk article by article to learn which article each chunk is from.
    titles, article_of = [], []
    for article in Chunker.read_file(CORPUS).split(ARTICLE_DELIM):
        title = re.search(r"^# (.+)$", article, re.MULTILINE).group(1)
        count = len(Chunker.chunk_text(article, rag._count_text_tokens, CHUNK_TOKENS))
        article_of += [len(titles)] * count
        titles.append(title)
    assert len(article_of) == len(rag.chunks)

    # A flat picture of the embedding space. Cosine, like the search itself.
    points = TSNE(
        n_components=2, metric="cosine", perplexity=30, init="random",
        random_state=7,
    ).fit_transform(rag.embeddings)
    low, high = points.min(axis=0), points.max(axis=0)
    points = (points - low) / (high - low)

    cases = load("eval/test_set.json")
    answers = load("eval/answers.json")
    grades = load("eval/grades.json")
    replies = {key: load(f"eval/comparison/{key}.json") for key, _, _ in MODELS}
    wrong = {key: set(load("eval/comparison/grades.json")[key]["incorrect_ids"])
             for key, _, _ in MODELS}

    TRACES.mkdir(parents=True, exist_ok=True)
    questions, reciprocal, drifted = [], [], []
    for number, (case, answer, grade) in enumerate(
            zip(cases, answers, grades, strict=True), start=1):
        question = case["question"]
        assert question == answer["question"] == grade["question"]
        candidates, searches = rag.trace(question)
        groups = [[normalize(q) for q in group] for group in case["source_quotes"]]

        ranks = [None] * len(groups)  # where each required fact first shows up
        for candidate in candidates:
            text = rag.chunks[candidate["chunk"]]
            flat = normalize(text)
            facts = [n for n, group in enumerate(groups)
                     if any(quote in flat for quote in group)]
            for fact in facts:
                ranks[fact] = ranks[fact] or candidate["rerank"][0]
            title = titles[article_of[candidate["chunk"]]]
            candidate |= {
                "article": title,
                "section": section_of(text, title),
                "text": text.strip(),
                "quotes": [q for n in facts for q in groups[n] if q in flat],
            }

        # Name every result, including ones that missed the shortlist.
        for results in searches.values():
            for result in results:
                title = titles[article_of[result[0]]]
                fused = result.pop()
                result += [title, section_of(rag.chunks[result[0]], title), fused]

        top = [c["chunk"] for c in candidates[:K]]
        if top != answer["retrieved"]:
            drifted.append((number, answer["retrieved"], top))
        hit = None
        if groups:
            hit = all(rank and rank <= K for rank in ranks)
            reciprocal.append(1 / max(ranks) if hit else 0)

        for key, _, _ in MODELS:
            assert replies[key][number - 1]["question"] == question
        questions.append({
            "id": number,
            "type": case["type"],
            "question": question,
            "hit": hit,
            "correct": {key: number not in wrong[key] for key, _, _ in MODELS},
        })
        save(TRACES / f"{number}.json", {
            "id": number,
            "reference": case["reference_answer"],
            "faithful": grade["faithful"],
            "note": grade["note"],
            "searches": searches,
            "candidates": candidates,
            "replies": {key: replies[key][number - 1]["answer"] for key, _, _ in MODELS},
        })

    save(DATA / "questions.json", questions)
    save(DATA / "models.json", [
        {"key": key, "name": name, "cost": cost} for key, name, cost in MODELS])
    save(DATA / "corpus.json", {
        "articles": titles,
        "points": [[round(float(x), 4), round(float(y), 4), article]
                   for (x, y), article in zip(points, article_of)],
    })

    hits = sum(q["hit"] is True for q in questions)
    print(f"{len(rag.chunks)} chunks, {len(titles)} articles, {len(questions)} questions")
    print(f"hit rate@{K}: {hits}/{len(reciprocal)}   MRR: {sum(reciprocal) / len(reciprocal):.2f}")
    # The saved answers were written from the chunks in eval/answers.json. If
    # retrieval has changed since, the site would pair them with other chunks.
    for number, saved, now in drifted:
        print(f"WARNING question {number}: answered from {saved}, now retrieves {now}")


if __name__ == "__main__":
    main()
