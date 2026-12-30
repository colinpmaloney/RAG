"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { K } from "@/lib/types";
import css from "./Tour.module.css";

export type Example = {
  id: number;
  label: string;
  question: string;
  answerable: boolean;
  correct: boolean;
  reply: string;
  reference: string;
  /** Chunk numbers of the 20 shortlisted passages, best first. */
  shortlist: number[];
  top: { chunk: number; article: string; section: string }[];
  /** The best-ranked passage that holds the answer, if one was shortlisted. */
  evidence: { rank: number; article: string; quote: string } | null;
};

type Score = { correct: number; answerable: number; declined: number; unanswerable: number };
type Props = { examples: Example[]; passages: number; articles: number; score: Score };

const STEPS = ["Question", "Search", "Narrow", "Answer", "Results"];
const NEXT = ["Search the passages", "Narrow them down", "Get the answer", "See the test results"];

// The dot field, in SVG units. In step 3 the best five line up beside their names.
const COLUMNS = 26;
const GAP = 20;
const ROW = 100;
const place = (i: number) => [
  (i % COLUMNS) * GAP + GAP / 2,
  Math.floor(i / COLUMNS) * GAP + GAP / 2,
];

export default function Tour({ examples, passages, articles, score }: Props) {
  const [step, setStep] = useState(0);
  const [chosen, setChosen] = useState(0);
  const ex = examples[chosen];
  const last = step === STEPS.length - 1;

  // Links such as /#q21 were made when the explorer was the home page.
  useEffect(() => {
    const { hash } = window.location;
    if (/^#q\d+$/.test(hash)) window.location.replace(`/explorer${hash}`);
  }, []);

  const { heading, text, term } = explain(step, ex, articles, score);

  return (
    <div className={css.page}>
      <header className={css.top}>
        <h1>RAG from Scratch</h1>
        <Link href="/explorer">Detailed version</Link>
      </header>

      <nav aria-label="Steps">
        <ol className={css.steps}>
          {STEPS.map((name, i) => (
            <li key={name}>
              <button
                aria-label={`Step ${i + 1}: ${name}`}
                aria-current={i === step ? "step" : undefined}
                data-done={i <= step}
                onClick={() => setStep(i)}
              >
                <span>{name}</span>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <main className={css.main}>
        <section className={css.story}>
          <div className={css.words} aria-live="polite">
            <h2>{heading}</h2>
            {text}
            {term && (
              <p className={css.term}>
                <span>In technical terms</span> {term}
              </p>
            )}
          </div>
          {step === 0 && (
            <fieldset className={css.choices}>
              <legend>Pick a question to follow</legend>
              {examples.map((e, i) => (
                <label key={e.id}>
                  <input
                    type="radio"
                    name="question"
                    checked={i === chosen}
                    onChange={() => setChosen(i)}
                  />
                  <span>
                    {e.question}
                    <small>{e.label}</small>
                  </span>
                </label>
              ))}
            </fieldset>
          )}
          <div className={css.controls}>
            <button className={css.next} onClick={() => setStep(last ? 0 : step + 1)}>
              {last ? "Try another question" : NEXT[step]}
            </button>
            {step > 0 && !last && <button onClick={() => setStep(step - 1)}>Back</button>}
          </div>
        </section>

        <section className={css.picture} aria-label="Illustration">
          {step > 0 && !last && <p className={css.asked}>“{ex.question}”</p>}
          {step < 3 && <Passages step={step} ex={ex} total={passages} />}
          {step === 3 && <Answer ex={ex} />}
          {last && <Results score={score} />}
        </section>
      </main>
    </div>
  );
}

function explain(step: number, ex: Example, articles: number, score: Score) {
  const steps: { heading: string; text: ReactNode; term?: string }[] = [
    {
      heading: "An open-book exam for AI",
      text: (
        <p>
          On its own, an AI model answers from memory, and it can make things up. This app looks
          the facts up first, in {articles} Wikipedia articles, then answers from what it found.
          That is called RAG, or retrieval-augmented generation.
        </p>
      ),
    },
    {
      heading: `Find ${ex.shortlist.length} likely passages`,
      text: (
        <p>
          Two searches run on every question. One looks for similar meaning, the other for
          matching words. Together they pick the {ex.shortlist.length} passages lit up here.
        </p>
      ),
      term: "Hybrid search: vector embeddings and BM25, merged with reciprocal rank fusion",
    },
    {
      heading: `Keep the best ${K}`,
      text: (
        <>
          <p>
            A slower, more careful model reads the question beside each passage and ranks them
            again. Only the top {K} go on.
          </p>
          <p>
            <strong>{outcome(ex)}</strong>
          </p>
        </>
      ),
      term: "Reranking with a cross-encoder",
    },
    {
      heading: "Answer from those passages",
      text: (
        <p>
          The AI model gets the question and the {K} passages. It is told to use only what they
          say, and to admit it when the answer isn&apos;t there.
        </p>
      ),
      term: "Grounded generation with Amazon Nova Micro on AWS Bedrock",
    },
    {
      heading: "Does it work? I measured it",
      text: (
        <p>
          The app was tested on {score.answerable + score.unanswerable} questions, including{" "}
          {score.unanswerable} that the articles can&apos;t answer. I built each step in Python
          without a RAG framework, so I could test the steps separately and see which one caused a
          mistake.
        </p>
      ),
      term: "Retrieval and answer evaluation",
    },
  ];
  return steps[step];
}

function outcome({ answerable, evidence }: Example) {
  if (!answerable) return "None of these holds the answer, because the articles never say.";
  if (!evidence) return "The passage with the answer was not found.";
  return evidence.rank <= K
    ? `The passage with the answer came out number ${evidence.rank}.`
    : `The passage with the answer came out number ${evidence.rank}, so it missed the cut.`;
}

/** Every passage is a dot. The same five dots stay on screen from start to finish. */
function Passages({ step, ex, total }: { step: number; ex: Example; total: number }) {
  const lit = new Set(ex.shortlist);
  const rank = new Map(ex.top.map((t, i) => [t.chunk, i]));
  const isAnswer = (i: number) => ex.evidence?.rank === i + 1;
  const captions = [
    `Each dot is one short passage from the articles. There are ${total}.`,
    `${total} passages, ${lit.size} picked`,
    `${lit.size} passages, ${K} kept`,
  ];

  return (
    <figure className={css.figure}>
      <div className={css.field} data-step={step}>
        <svg viewBox={`0 0 ${COLUMNS * GAP} ${K * ROW}`} aria-hidden="true">
          {Array.from({ length: total }, (_, i) => {
            const r = rank.get(i);
            const kept = step === 2 && r !== undefined;
            const [x, y] = kept ? [16, r * ROW + ROW / 2] : place(i);
            const size = kept ? 2.6 : step > 0 && lit.has(i) ? 1.7 : 1;
            return (
              <circle
                key={i}
                r={5}
                className={css.dot}
                data-lit={step > 0 && lit.has(i)}
                data-answer={kept && isAnswer(r)}
                data-gone={step === 2 && !kept}
                style={{ transform: `translate(${x}px, ${y}px) scale(${size})` }}
              />
            );
          })}
        </svg>
        {step === 2 && (
          <ol className={css.kept}>
            {ex.top.map((t, i) => (
              <li key={t.chunk}>
                <strong>{t.article}</strong>
                <span>{t.section}</span>
                {isAnswer(i) && <em>Has the answer</em>}
              </li>
            ))}
          </ol>
        )}
      </div>
      <figcaption>{captions[step]}</figcaption>
    </figure>
  );
}

function Answer({ ex }: { ex: Example }) {
  const used = ex.evidence && ex.evidence.rank <= K ? ex.evidence : null;
  return (
    <div className={css.answer}>
      <p className={css.reply}>{ex.reply}</p>
      <h3 className={ex.correct ? "right" : "wrong"}>
        {!ex.correct ? "✕ Wrong" : ex.answerable ? "✓ Correct" : "✓ Right to decline"}
      </h3>
      {!ex.answerable ? (
        <p>The articles don&apos;t say, so it admitted that instead of guessing.</p>
      ) : used ? (
        <p>
          Backed by the {used.article} article: <mark>“{used.quote}”</mark>
        </p>
      ) : (
        <p>
          The right answer: {ex.reference} The AI never saw that passage, so the mistake began
          in the search, not in the writing.
        </p>
      )}
    </div>
  );
}

function Results({ score }: { score: Score }) {
  return (
    <div className={css.results}>
      <dl>
        <div>
          <dd>{score.correct} of {score.answerable}</dd>
          <dt>questions answered correctly</dt>
        </div>
        <div>
          <dd>{score.declined} of {score.unanswerable}</dd>
          <dt>unanswerable questions declined, not guessed</dt>
        </div>
        <div>
          <dd>$0.04</dd>
          <dt>AI model cost per 1,000 questions</dt>
        </div>
      </dl>
      <p>
        Recorded from real runs. Answers were graded by an AI assistant (Claude) and have not been
        checked by hand.
      </p>
      <p>
        <Link href="/explorer">Explore all {score.answerable + score.unanswerable} questions</Link>
        <a href="https://github.com/colinpmaloney/RAG">Source code</a>
      </p>
    </div>
  );
}
