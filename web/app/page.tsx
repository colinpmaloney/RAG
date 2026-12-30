import Tour, { type Example } from "@/components/Tour";
import { corpus, questions } from "@/lib/data";
import { readTrace } from "@/lib/readTrace";
import { K, shortTitle } from "@/lib/types";

/** One question for each way a run can end, so the tour shows a failure too. */
const EXAMPLES: [number, string][] = [
  [38, "One it gets right"],
  [3, "One the articles can't answer"],
  [16, "One it gets wrong"],
];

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
    shortlist: ranked.map((c) => c.chunk),
    top: ranked.slice(0, K).map((c) => ({
      chunk: c.chunk,
      article: shortTitle(c.article),
      section: c.section.split(" > ").at(-1)!,
    })),
    evidence: evidence
      ? { rank: evidence.rerank[0], article: shortTitle(evidence.article), quote: evidence.quotes[0] }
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
