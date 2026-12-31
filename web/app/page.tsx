import Tour, { type Example } from "@/components/Tour";
import { corpus, questions } from "@/lib/data";
import { readTrace } from "@/lib/readTrace";
import { K, shortTitle, type SearchResult } from "@/lib/types";

/** One question for each way a run can end, so the tour shows a failure too. */
const EXAMPLES: [number, string][] = [
  [38, "One it gets right"],
  [3, "One the articles can't answer"],
  [16, "One it gets wrong"],
];

const passage = (chunk: number, article: string, section: string) => ({
  chunk,
  article: shortTitle(article),
  section: section.split(" > ").at(-1)!,
});

const best = (results: SearchResult[]) =>
  results.slice(0, K).map(([chunk, , article, section]) => passage(chunk, article, section));

function example([id, label]: [number, string]): Example {
  const { question, hit, correct } = questions.find((q) => q.id === id)!;
  const trace = readTrace(id);
  const ranked = [...trace.candidates].sort((a, b) => a.rerank[0] - b.rerank[0]);
  const evidence = ranked.find((c) => c.quotes.length);
  const combined = [...ranked].sort((a, b) => a.fused - b.fused);
  return {
    id,
    label,
    question,
    answerable: hit !== null,
    correct: correct["nova-micro"],
    reply: trace.replies["nova-micro"],
    reference: trace.reference,
    searches: { meaning: best(trace.searches.semantic), words: best(trace.searches.keyword) },
    combined: combined
      .filter((c) => c.fused <= K || c === evidence)
      .map((c) => ({
        ...passage(c.chunk, c.article, c.section),
        meaning: c.semantic[0],
        words: c.keyword[0],
        place: c.fused,
      })),
    reranked: combined.map((c) => c.rerank[0]),
    top: ranked.slice(0, K).map((c) => passage(c.chunk, c.article, c.section)),
    evidence: evidence
      ? {
          chunk: evidence.chunk,
          meaning: evidence.semantic[0],
          words: evidence.keyword[0],
          fused: evidence.fused,
          rank: evidence.rerank[0],
          article: shortTitle(evidence.article),
          quote: evidence.quotes[0],
        }
      : null,
  };
}

export default function Page() {
  const answerable = questions.filter((q) => q.hit !== null);
  const unanswerable = questions.filter((q) => q.hit === null);
  const right = (list: typeof questions) => list.filter((q) => q.correct["nova-micro"]).length;

  return (
    <Tour
      examples={EXAMPLES.map(example)}
      passages={corpus.points.length}
      articles={corpus.articles.length}
      score={{
        correct: right(answerable),
        answerable: answerable.length,
        declined: right(unanswerable),
        unanswerable: unanswerable.length,
      }}
    />
  );
}
