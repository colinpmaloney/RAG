import type { ReactNode } from "react";
import type { Candidate } from "@/lib/types";
import { K } from "@/lib/types";

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Mark the evidence. Quotes have their whitespace collapsed; the text doesn't. */
function highlight(text: string, quotes: string[]): ReactNode {
  if (!quotes.length) return text;
  const pattern = quotes.map((q) => q.split(" ").map(escape).join("\\s+")).join("|");
  return text
    .split(new RegExp(`(${pattern})`))
    .map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));
}

/** Turn the wiki markup left in a chunk into headings and paragraphs. */
function body(text: string, quotes: string[]): ReactNode {
  return text
    .split("\n")
    .filter((line) => line.trim())
    .map((line, i) => {
      const heading = /^(?:={2,4} |# )?(.+?) ={2,4}$/.exec(line) ?? /^# (.+)$/.exec(line);
      return heading ? <h4 key={i}>{heading[1]}</h4> : <p key={i}>{highlight(line, quotes)}</p>;
    });
}

export default function Passage({
  candidate: c,
  answerable,
}: {
  candidate: Candidate;
  answerable: boolean;
}) {
  const sent = c.rerank[0] <= K;
  return (
    <aside className="passage" aria-label="Selected chunk">
      <h3>{c.article}</h3>
      <p className="where">
        {c.section}, chunk {c.chunk}
      </p>
      <dl>
        <div><dt>Meaning</dt><dd>#{c.semantic[0]}</dd><dd>{c.semantic[1].toFixed(2)}</dd></div>
        <div><dt>Keywords</dt><dd>#{c.keyword[0]}</dd><dd>{c.keyword[1].toFixed(1)}</dd></div>
        <div><dt>Fused</dt><dd>#{c.fused}</dd><dd /></div>
        <div><dt>Reranked</dt><dd>#{c.rerank[0]}</dd><dd>{c.rerank[1].toFixed(1)}</dd></div>
      </dl>
      <p className="verdict">
        {sent ? "Sent to the model" : "Not sent to the model"}
        {c.quotes.length > 0 && ", contains evidence"}
        {!answerable && sent && ", but doesn't answer the question"}
      </p>
      <div className="text" tabIndex={0} role="region" aria-label="Chunk text">
        {body(c.text, c.quotes)}
      </div>
    </aside>
  );
}
