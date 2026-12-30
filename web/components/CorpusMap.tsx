"use client";

import { useMemo, useState } from "react";
import type { Candidate, Corpus, Question } from "@/lib/types";
import { roleOf } from "./PipelineChart";

const W = 720;
const H = 460;
const PAD = 26;
const px = (x: number) => PAD + x * (W - 2 * PAD);
const py = (y: number) => PAD + y * (H - 2 * PAD);
const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

type Props = { corpus: Corpus; candidates: Candidate[]; question: Question };

export default function CorpusMap({ corpus, candidates, question }: Props) {
  const [article, setArticle] = useState<number | null>(null);

  const centres = useMemo(
    () =>
      corpus.articles.map((_, i) => {
        const own = corpus.points.filter((p) => p[2] === i);
        return { x: px(median(own.map((p) => p[0]))), y: py(median(own.map((p) => p[1]))), size: own.length };
      }),
    [corpus],
  );

  // How many of the 20 shortlisted chunks each article supplied.
  const sources = useMemo(() => {
    const counts = new Map<number, number>();
    for (const c of candidates) {
      const index = corpus.articles.indexOf(c.article);
      counts.set(index, (counts.get(index) ?? 0) + 1);
    }
    return [...counts].sort((a, b) => b[1] - a[1]);
  }, [corpus, candidates]);

  // Drawn last means drawn on top, so the evidence is never covered.
  const byImportance = [...candidates].sort(
    (a, b) => a.quotes.length - b.quotes.length || b.rerank[0] - a.rerank[0],
  );
  const label = article === null ? null : centres[article];

  return (
    <section className={question.hit === null ? "map unanswerable" : "map"}>
      <div>
        <h2>Where the shortlist came from</h2>
        <p>
          Each dot is one of the {corpus.points.length} chunks, placed so that chunks with similar
          embeddings sit together. The 20 shortlisted for “{question.question}” are lit. Dots far apart may
          still be related, because the map flattens 384 dimensions into two.
        </p>
        <ul onPointerLeave={() => setArticle(null)}>
          {sources.map(([index, count]) => (
            <li key={index}>
              <button
                aria-pressed={article === index}
                onPointerEnter={(e) => e.pointerType === "mouse" && setArticle(index)}
                onClick={() => setArticle(index)}
              >
                <span>{corpus.articles[index]}</span>
                <span>{count}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Map of corpus chunks by similarity">
        {corpus.points.map(([x, y, a], i) => (
          <circle
            key={i}
            className="dot"
            data-lit={article === a}
            cx={px(x)}
            cy={py(y)}
            r={3}
            onPointerEnter={() => setArticle(a)}
          >
            <title>{corpus.articles[a]}</title>
          </circle>
        ))}
        {byImportance.map((c) => {
          const [x, y, a] = corpus.points[c.chunk];
          return (
            <circle
              key={c.chunk}
              className={`lit ${roleOf(c)}`}
              cx={px(x)}
              cy={py(y)}
              r={7}
              onPointerEnter={() => setArticle(a)}
            >
              <title>{`${c.article}, ${c.section}`}</title>
            </circle>
          );
        })}
        {label && article !== null && (
          <text
            x={Math.min(Math.max(label.x, 110), W - 110)}
            y={Math.max(label.y - 14, 18)}
            textAnchor="middle"
          >
            {corpus.articles[article]}, {label.size} chunks
          </text>
        )}
      </svg>
    </section>
  );
}
