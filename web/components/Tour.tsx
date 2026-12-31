"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { FUSE_MS, fuseIntoList } from "@/lib/morph";
import { K } from "@/lib/types";
import css from "./Tour.module.css";

type Passage = { chunk: number; article: string; section: string };
/** A passage's rank in each search, and its place once they are combined. */
type Combined = Passage & { meaning: number; words: number; place: number };

export type Example = {
  id: number;
  label: string;
  question: string;
  answerable: boolean;
  correct: boolean;
  reply: string;
  reference: string;
  /** The first few results of each search. */
  searches: { meaning: Passage[]; words: Passage[] };
  /** The start of the combined list, and the passage with the answer. */
  combined: Combined[];
  /** The rank the reranker gave each of the top 20, in the order they went in. */
  reranked: number[];
  /** The passages sent to the model, best first. */
  top: Passage[];
  /** The best passage that holds the answer, if shortlisted, and its rank at each stage. */
  evidence: {
    chunk: number;
    meaning: number;
    words: number;
    fused: number;
    rank: number;
    article: string;
    quote: string;
  } | null;
};

type Score = { correct: number; answerable: number; declined: number; unanswerable: number };
type Props = { examples: Example[]; passages: number; articles: number; score: Score };

const STEPS = ["Question", "Search", "Fuse", "Narrow", "Answer", "Results"];
const [SEARCH, FUSE, NARROW, ANSWER] = [1, 2, 3, 4];
const NEXT = [
  "Search the passages",
  "Combine the two lists",
  "Rerank the top 20",
  `Answer from the top ${K}`,
  "See the test results",
];

// The dot field, in SVG units.
const WIDTH = 520;
const HEIGHT = 500;
const spot = (i: number, columns: number, rows: number) => [
  ((i % columns) + 0.5) * (WIDTH / columns),
  (Math.floor(i / columns) + 0.5) * (HEIGHT / rows),
];
const inField = (i: number) => spot(i, 26, 25);
const inShortlist = (i: number) => spot(i, K, 4);

/** How long the top 20 stay in their old order before they are reranked. */
const RERANK_AFTER_MS = 1500;

export default function Tour({ examples, passages, articles, score }: Props) {
  const [step, setStep] = useState(0);
  const [chosen, setChosen] = useState(0);
  const ex = examples[chosen];
  const last = step === STEPS.length - 1;
  // True while the search results move into the combined list.
  const [fusing, setFusing] = useState(false);

  const goTo = (next: number) => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setFusing(step === SEARCH && next === FUSE && !calm);
    setStep(next);
  };

  // Links such as /#q21 were made when the explorer was the home page.
  useEffect(() => {
    const { hash } = window.location;
    if (/^#q\d+$/.test(hash)) window.location.replace(`/explorer${hash}`);
  }, []);

  const { heading, text, term } = explain(step, ex, articles, passages, score);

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
                onClick={() => i !== step && goTo(i)}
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
            <button className={css.next} onClick={() => goTo(last ? 0 : step + 1)}>
              {last ? "Try another question" : NEXT[step]}
            </button>
            {step > 0 && !last && <button onClick={() => goTo(step - 1)}>Back</button>}
          </div>
        </section>

        <section className={css.picture} aria-label="Illustration">
          {step > 0 && !last && <p className={css.asked}>“{ex.question}”</p>}
          {step < ANSWER && (
            <Passages
              step={step}
              ex={ex}
              total={passages}
              fusing={fusing}
              onFused={() => setFusing(false)}
            />
          )}
          {step === ANSWER && <Answer ex={ex} />}
          {last && <Results score={score} />}
        </section>
      </main>

      <footer className={css.credit}>
        Built by <a href="https://resume-site-peach-eight.vercel.app">Colin Maloney</a>
      </footer>
    </div>
  );
}

function explain(step: number, ex: Example, articles: number, passages: number, score: Score) {
  const { evidence } = ex;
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
      heading: "Search two ways",
      text: (
        <>
          <p>
            One search looks for similar meaning, so it copes with rewording. The other looks for
            matching words, so it catches exact names. Each one ranks all {passages} passages.
          </p>
          {evidence && (
            <p>
              <strong>
                The passage with the answer is number {evidence.meaning} by meaning and number{" "}
                {evidence.words} by words.
              </strong>
            </p>
          )}
        </>
      ),
      term: "Hybrid search: vector embeddings and BM25",
    },
    {
      heading: "Combine them into one list",
      text: (
        <>
          <p>
            The two rankings become one. Every passage is scored by its place in both, so doing
            well in both can beat coming first in only one. All {passages} are still in.
          </p>
          {evidence && (
            <p>
              <strong>
                The passage with the answer is now number {evidence.fused} of {passages}.
              </strong>
            </p>
          )}
        </>
      ),
      term: "Reciprocal rank fusion",
    },
    {
      heading: `Rerank the top ${ex.reranked.length}`,
      text: (
        <>
          <p>
            Only the top {ex.reranked.length} of the combined list go on. A slower, more careful
            model reads the question beside each one and puts them in a new order.
          </p>
          <p>
            <strong>{outcome(ex)}</strong>
          </p>
        </>
      ),
      term: "Reranking with a cross-encoder",
    },
    {
      heading: `Answer from the top ${K}`,
      text: (
        <p>
          The AI model gets the question and the top {K} passages. It is told to use only what
          they say, and to admit it when the answer isn&apos;t there.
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
  return `The passage with the answer goes from number ${evidence.fused} to number ${evidence.rank}.`;
}

type PassagesProps = {
  step: number;
  ex: Example;
  total: number;
  fusing: boolean;
  onFused: () => void;
};

/** The picture for the first four steps: dots, two result lists, one combined list, 20 dots. */
function Passages({ step, ex, total, fusing, onFused }: PassagesProps) {
  const field = useRef<HTMLDivElement>(null);
  const done = useRef(onFused);
  done.current = onFused;
  // The top 20 arrive in their old order, then move to their new one.
  const [reordered, setReordered] = useState(false);

  useLayoutEffect(() => {
    if (!fusing) return;
    const undo = fuseIntoList(field.current!);
    const timer = setTimeout(() => done.current(), FUSE_MS);
    return () => {
      clearTimeout(timer);
      undo();
    };
  }, [fusing]);

  useEffect(() => {
    if (step !== NARROW) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(() => setReordered(true), calm ? 0 : RERANK_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setReordered(false);
    };
  }, [step]);

  const answer = ex.evidence?.chunk;
  const { meaning, words } = ex.searches;
  const listed = [...meaning, ...words].some((p) => p.chunk === answer);
  const orange = " Orange has the answer.";
  const captions = [
    `Each dot is one short passage from the articles. There are ${total}.`,
    `The top ${K} from each search.${listed ? orange : ""}`,
    `The start of the combined list. It goes on to number ${total}.${answer ? orange : ""}`,
    `${reordered ? "The new order, best at the top left" : "The order they came in"}. Numbers are places in the combined list.${answer ? orange : ""}`,
  ];

  return (
    <figure className={css.figure}>
      <div className={css.field} ref={field}>
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-hidden="true">
          {Array.from({ length: total }, (_, i) => {
            const big = step > 0 && i < ex.reranked.length;
            const kept = big && step === NARROW;
            const [x, y] = big ? inShortlist(reordered ? ex.reranked[i] - 1 : i) : inField(i);
            return (
              <g
                key={i}
                className={css.dot}
                data-lit={big}
                data-answer={big && ex.evidence?.fused === i + 1}
                data-gone={step > 0 && !kept}
                style={{ transform: `translate(${x}px, ${y}px) scale(${big ? 5.6 : 1})` }}
              >
                <circle r={5} />
                {kept && <text dy="0.35em">{i + 1}</text>}
              </g>
            );
          })}
        </svg>
        {(step === SEARCH || fusing) && (
          <div className={css.searches} data-leaving={fusing} aria-hidden={fusing}>
            <SearchList title="Similar meaning" name="meaning" results={meaning} answer={answer} />
            <SearchList title="Matching words" name="words" results={words} answer={answer} />
          </div>
        )}
        {step === FUSE && <CombinedList rows={ex.combined} answer={answer} />}
      </div>
      <figcaption>{captions[step]}</figcaption>
    </figure>
  );
}

type SearchListProps = {
  title: string;
  name: "meaning" | "words";
  results: Passage[];
  answer?: number;
};

function SearchList({ title, name, results, answer }: SearchListProps) {
  return (
    <div>
      <h3>{title}</h3>
      <ol>
        {results.map((r, i) => (
          <li key={r.chunk}>
            <b
              className={css.badge}
              data-badge={`${name}-${r.chunk}`}
              data-answer={r.chunk === answer}
            >
              {i + 1}
            </b>
            <Name passage={r} />
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Each row shows a passage's two ranks becoming one place. */
function CombinedList({ rows, answer }: { rows: Combined[]; answer?: number }) {
  return (
    <table className={css.combined}>
      <thead>
        <tr>
          <th scope="col">Meaning</th>
          <th scope="col">Words</th>
          <th scope="col">Combined</th>
          <th scope="col">Passage</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.chunk} data-answer={r.chunk === answer} data-gap={r.place > K}>
            {(["meaning", "words"] as const).map((name) => (
              <td key={name}>
                <b className={css.badge} data-cell={`${name}-${r.chunk}`} data-answer={r.chunk === answer}>
                  {r[name]}
                </b>
              </td>
            ))}
            <td className={css.place}>{r.place}</td>
            <td><Name passage={r} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Name({ passage }: { passage: Passage }) {
  return (
    <span className={css.name}>
      <strong>{passage.article}</strong>
      <small>{passage.section}</small>
    </span>
  );
}

function Answer({ ex }: { ex: Example }) {
  const used = ex.evidence && ex.evidence.rank <= K ? ex.evidence : null;
  return (
    <div className={css.answer}>
      <h3>The {K} passages it gets</h3>
      <ol className={css.sent}>
        {ex.top.map((t) => (
          <li key={t.chunk} data-answer={t.chunk === ex.evidence?.chunk}>
            {t.article} <small>{t.section}</small>
          </li>
        ))}
      </ol>
      <h3>Its answer</h3>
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
          The right answer: {ex.reference} That passage was number {ex.evidence?.rank} after the
          rerank, so the AI never saw it. The mistake began in the search, not in the writing.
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
