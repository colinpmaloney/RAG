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

const passage = (article: string, section: string) => ({
  article: shortTitle(article),
  section: section.split(" > ").at(-1)!,
});

const best = (results: SearchResult[]) =>
  results.slice(0, K).map(([, , article, section, fused]) => ({
    ...passage(article, section),
    fused,
  }));

function example([id, label]: [number, string]): Example {
  const { question, hit, correct } = questions.find((q) => q.id === id)!;
  const trace = readTrace(id);
  const ranked = [...trace.candidates].sort((a, b) => a.rerank[0] - b.rerank[0]);
  const evidence = ranked.find((c) => c.quotes.length);
  return {
    id,
    label,
    question,
    answerable: hit !== null,
    correct: correct["nova-micro"],
    reply: trace.replies["nova-micro"],
    reference: trace.reference,
    searches: { meaning: best(trace.searches.semantic), words: best(trace.searches.keyword) },
    reranked: [...ranked].sort((a, b) => a.fused - b.fused).map((c) => c.rerank[0]),
    top: ranked.slice(0, K).map((c) => ({ ...passage(c.article, c.section), fused: c.fused })),
    evidence: evidence
      ? {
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
