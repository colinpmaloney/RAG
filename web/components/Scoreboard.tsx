"use client";

import { useState } from "react";
import type { Model, Question, QuestionType } from "@/lib/types";
import { TYPE_NAMES } from "@/lib/types";

type Props = {
  questions: Question[];
  models: Model[];
  selected: number;
  onSelect: (id: number) => void;
};

export default function Scoreboard({ questions, models, selected, onSelect }: Props) {
  const [hovered, setHovered] = useState<number | null>(null);
  const misses = (q: Question) => models.filter((m) => !q.correct[m.key]).length;
  const groups = (Object.keys(TYPE_NAMES) as QuestionType[]).map((type) => ({
    type,
    questions: questions
      .filter((q) => q.type === type)
      .sort((a, b) => misses(b) - misses(a) || a.id - b.id),
  }));
  const answerable = questions.filter((q) => q.hit !== null);
  const caption = questions.find((q) => q.id === (hovered ?? selected))!;

  return (
    <section className="scores">
      <h2>Every question, every model</h2>
      <p className="lede">
        Each column is one question. A solid square is a wrong answer. Choose a column to open
        that question in the explorer.
      </p>
      <div className="scroll">
        <div className="matrix" onPointerLeave={() => setHovered(null)}>
          <div className="models">
            <span className="group">&nbsp;</span>
            {models.map((m) => (
              <span key={m.key}>{m.name}</span>
            ))}
          </div>
          {groups.map((g) => (
            <div key={g.type}>
              <span className="group">{TYPE_NAMES[g.type]}</span>
              <div className="columns">
                {g.questions.map((q) => {
                  const wrong = models.filter((m) => !q.correct[m.key]).map((m) => m.name);
                  return (
                    <button
                      key={q.id}
                      aria-current={q.id === selected}
                      aria-label={`${q.question} ${wrong.length ? `Wrong: ${wrong.join(", ")}` : "All correct"}`}
                      onPointerEnter={() => setHovered(q.id)}
                      onFocus={() => setHovered(q.id)}
                      onBlur={() => setHovered(null)}
                      onClick={() => onSelect(q.id)}
                    >
                      {models.map((m) => (
                        <i key={m.key} data-wrong={!q.correct[m.key]} />
                      ))}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
      <p className="caption">{caption.question}</p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Model</th>
              <th scope="col">Answerable, correct</th>
              <th scope="col">Unanswerable, refused</th>
              <th scope="col">Cost per 1,000 questions</th>
            </tr>
          </thead>
          <tbody>
            {models.map((m) => (
              <tr key={m.key}>
                <th scope="row">{m.name}</th>
                <td>{answerable.filter((q) => q.correct[m.key]).length} of {answerable.length}</td>
                <td>
                  {questions.filter((q) => q.hit === null && q.correct[m.key]).length} of{" "}
                  {questions.length - answerable.length}
                </td>
                <td>{m.cost ? `$${m.cost.toFixed(2)}` : "Free, runs locally"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
