import type { ReactNode } from "react";
import type { Model, Question, Trace } from "@/lib/types";

/** Bold is the only Markdown handled. The few bullet lists read fine as plain text. */
function bold(text: string): ReactNode {
  return text.split(/\*\*(.+?)\*\*/).map((p, i) => (i % 2 ? <strong key={i}>{p}</strong> : p));
}

type Props = { trace: Trace; question: Question; models: Model[] };

export default function Replies({ trace, question, models }: Props) {
  return (
    <section className="replies">
      <h2>Same five passages, four models</h2>
      <p className="lede">
        <strong>Reference answer:</strong> {trace.reference}
      </p>
      <div className="grid">
        {models.map((m) => {
          const right = question.correct[m.key];
          return (
            <article key={m.key}>
              <h3>
                {m.name}
                <span className={right ? "right" : "wrong"}>{right ? "✓ Correct" : "✕ Wrong"}</span>
              </h3>
              <p>{bold(trace.replies[m.key])}</p>
              {m.key === "nova-micro" && (trace.note || trace.faithful === false) && (
                <p className="note">
                  {trace.faithful === false && <strong>Not faithful to the passages. </strong>}
                  {trace.note}
                </p>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
