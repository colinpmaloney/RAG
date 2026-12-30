"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Corpus, Model, Question, QuestionType, Trace } from "@/lib/types";
import { K, TYPE_NAMES } from "@/lib/types";
import { MORPH_MS, morphToDots } from "@/lib/morph";
import CorpusMap from "./CorpusMap";
import PipelineChart from "./PipelineChart";
import Passage from "./Passage";
import Replies from "./Replies";
import Scoreboard from "./Scoreboard";
import SearchLists from "./SearchLists";

const STAGES = [
  {
    name: "Search",
    text: "Two searches each rank all 650 chunks. One compares meaning, so it copes with rewording; the other matches exact words.",
  },
  {
    name: "Fuse",
    text: "The two rankings are merged by position, because their scores are on different scales (reciprocal rank fusion). The best 20 chunks go through.",
  },
  {
    name: "Rerank",
    text: "A slower, more careful model (a cross-encoder) reads the question beside each of the 20 chunks and reorders them. Only the top 5 are sent to the language model.",
  },
];
const STEP_MS = 2200;

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** One question for each way a run can end. */
const EXAMPLES: [number, string][] = [
  [38, "It works"],
  [16, "Search misses"],
  [59, "Model slips"],
  [3, "Unanswerable"],
];

type Filter = "all" | "wrong" | QuestionType;
const FILTERS: [Filter, string][] = [
  ["all", "All questions"],
  ["wrong", "Nova Micro got wrong"],
  ...(Object.entries(TYPE_NAMES) as [QuestionType, string][]),
];

type Props = { questions: Question[]; models: Model[]; corpus: Corpus; first: Trace };

export default function Explorer({ questions, models, corpus, first }: Props) {
  const [id, setId] = useState(first.id);
  const [trace, setTrace] = useState(first);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [stage, setStage] = useState(STAGES.length);
  const [playing, setPlaying] = useState(false);
  // True while the search tables turn into the chart's first column of dots.
  const [morphing, setMorphing] = useState(false);
  const plot = useRef<HTMLDivElement>(null);
  const tableTop = useRef(0);
  const [pinned, setPinned] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const cache = useRef(new Map([[first.id, first]]));
  const top = useRef<HTMLElement>(null);
  const list = useRef<HTMLUListElement>(null);

  const play = useCallback(() => {
    setMorphing(false);
    if (calm()) {
      setStage(STAGES.length);
      return;
    }
    setStage(1);
    setPlaying(true);
  }, []);

  const goTo = useCallback((next: number) => {
    const tables = plot.current?.querySelector(".searches:not(.leaving)");
    if (next === 1) setMorphing(false);
    else if (tables && !calm()) {
      tableTop.current = tables.getBoundingClientRect().top;
      setMorphing(true);
    }
    setStage(next);
  }, []);

  useLayoutEffect(() => {
    if (!morphing) return;
    const undo = morphToDots(plot.current!, tableTop.current);
    const timer = setTimeout(() => setMorphing(false), MORPH_MS);
    return () => {
      clearTimeout(timer);
      undo();
    };
  }, [morphing]);

  const select = useCallback((next: number) => {
    setId(next);
    // Bring the answer back into view if the choice was made further down.
    if (top.current && top.current.getBoundingClientRect().top < 0) {
      top.current.scrollIntoView();
    }
    window.history.replaceState(null, "", `#q${next}`);
  }, []);

  // A link such as #q21 opens that question.
  useEffect(() => {
    const read = () => {
      const next = Number(/^#q(\d+)$/.exec(window.location.hash)?.[1]);
      if (questions.some((q) => q.id === next)) setId(next);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [questions]);

  useEffect(() => {
    if (trace.id === id) return;
    let current = true;
    const show = (next: Trace) => {
      cache.current.set(next.id, next);
      if (!current) return;
      setTrace(next);
      setPinned(null);
      setHovered(null);
      setFailed(false);
      play();
    };
    const cached = cache.current.get(id);
    if (cached) show(cached);
    else {
      fetch(`/traces/${id}.json`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then(show)
        .catch(() => current && setFailed(true));
    }
    return () => {
      current = false;
    };
  }, [id, trace.id, play]);

  useEffect(() => {
    if (!playing || morphing) return;
    if (stage >= STAGES.length) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => goTo(stage + 1), STEP_MS);
    return () => clearTimeout(timer);
  }, [playing, morphing, stage, goTo]);

  const shown = useMemo(
    () =>
      questions.filter(
        (q) =>
          filter === "all" ||
          (filter === "wrong" ? !q.correct["nova-micro"] : q.type === filter),
      ),
    [questions, filter],
  );

  // Keep the open question in view without moving the page.
  useEffect(() => {
    const box = list.current;
    const item = box?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!box || !item) return;
    const offset = item.getBoundingClientRect().top - box.getBoundingClientRect().top;
    if (offset < 0 || offset + item.offsetHeight > box.clientHeight) {
      box.scrollTop += offset - box.clientHeight / 3;
    }
  }, [id, shown]);

  const question = questions.find((q) => q.id === trace.id)!;
  const { candidates } = trace;
  // Open on the evidence if there is any, or else on the top passage.
  const fallback = candidates.find((c) => c.quotes.length) ?? candidates[0];
  const active =
    candidates.find((c) => c.chunk === hovered) ??
    candidates.find((c) => c.chunk === pinned) ??
    fallback;

  return (
    <>
      <section className="bench" aria-label="Pipeline explorer" ref={top}>
        <div className="picker">
          <label htmlFor="filter">Show</label>
          <select id="filter" value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
            {FILTERS.map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </select>
          <ul ref={list}>
            {shown.map((q) => (
              <li key={q.id}>
                <button aria-current={q.id === id} onClick={() => select(q.id)}>
                  <span>{q.question}</span>
                  {!q.correct["nova-micro"] && <em className="wrong">✕ Wrong</em>}
                  {q.hit === null && <em>Unanswerable</em>}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="stage">
          <div className="examples" role="group" aria-label="Example questions">
            {EXAMPLES.map(([example, name]) => (
              <button key={example} aria-pressed={id === example} onClick={() => select(example)}>
                {name}
              </button>
            ))}
          </div>
          <h2 aria-live="polite">{question.question}</h2>
          <Result question={question} trace={trace} models={models} />
          {failed && (
            <p className="error" role="alert">
              That question didn&apos;t load. Check your connection and pick it again.
            </p>
          )}

          <div className="controls">
            <div role="group" aria-label="Pipeline stage">
              {STAGES.map((s, i) => (
                <button
                  key={s.name}
                  aria-pressed={stage === i + 1}
                  onClick={() => {
                    setPlaying(false);
                    goTo(i + 1);
                  }}
                >
                  {i + 1}. {s.name}
                </button>
              ))}
            </div>
            <button className="play" onClick={play} disabled={playing}>
              Play the stages
            </button>
          </div>
          <p className="explain">{STAGES[stage - 1].text}</p>

          <div className={question.hit === null ? "plot unanswerable" : "plot"} data-stage={stage} ref={plot}>
            {question.hit === null && (
              <p className="callout">
                <strong>Unanswerable</strong>
                {stage === 1
                  ? "These are just the closest matches. None of them holds the answer."
                  : stage === 2
                    ? "None of these 20 chunks holds the answer."
                    : `None of these top ${K} holds the answer, so the model should refuse.`}
              </p>
            )}
            {(stage === 1 || morphing) && (
              <SearchLists
                trace={trace}
                leaving={morphing}
                active={active.chunk}
                onHover={setHovered}
                onPin={setPinned}
              />
            )}
            {stage > 1 && (
              <PipelineChart
                candidates={candidates}
                stage={morphing ? 1 : stage}
                active={active.chunk}
                onHover={setHovered}
                onPin={setPinned}
              />
            )}
          </div>
          <ul className={question.hit === null ? "legend unanswerable" : "legend"}>
            {question.hit !== null && <li><i className="evidence" />Contains the evidence</li>}
            <li><i className="sent" />{question.hit === null ? "Sent to the model, but no answer inside" : `Sent to the model (top ${K})`}</li>
            <li><i className="rest" />Shortlisted, then dropped</li>
            {stage === 1 && <li><i className="out" />Never shortlisted</li>}
          </ul>
        </div>

        <Passage candidate={active} answerable={question.hit !== null} />
      </section>

      <Replies trace={trace} question={question} models={models} />
      <CorpusMap corpus={corpus} candidates={candidates} question={question} />
      <Scoreboard
        questions={questions}
        models={models}
        selected={id}
        onSelect={select}
      />
    </>
  );
}

const ordinals = new Intl.PluralRules("en", { type: "ordinal" });
const SUFFIX: Record<string, string> = { one: "st", two: "nd", few: "rd", other: "th" };
const ordinal = (n: number) => `${n}${SUFFIX[ordinals.select(n)]}`;

/** The end of the story, told first: what was replied and whether it was right. */
function Result({ question: q, trace, models }: { question: Question; trace: Trace; models: Model[] }) {
  const right = q.correct["nova-micro"];
  if (q.hit === null) {
    const refused = models.filter((m) => q.correct[m.key]).length;
    return (
      <div className="result none">
        <h3>Unanswerable on purpose</h3>
        <p>
          None of the articles say. Search still returns its {K} closest chunks, so the model has
          to notice that they don&apos;t help and refuse. {" "}
          {refused === models.length ? `All ${refused}` : `${refused} of ${models.length}`} models did.
        </p>
      </div>
    );
  }
  const evidence = trace.candidates.filter((c) => c.quotes.length);
  // With one evidence chunk, its journey can be told in a sentence.
  const only = evidence.length === 1 ? evidence[0] : null;
  const [before, after] = only ? [only.fused, only.rerank[0]] : [0, 0];
  const why = !q.hit
    ? only
      ? `The evidence only ranked ${ordinal(after)}. The model sees the top ${K}, so it never got it.`
      : `Some of the evidence missed the top ${K}, so the model never got it.`
    : !right
      ? "The evidence reached the model, so this mistake is the model's."
      : before > after
        ? `Reranking lifted the evidence from ${ordinal(before)} to ${ordinal(after)}, so the model saw it.`
        : "The evidence reached the model.";
  return (
    <div className={right ? "result good" : "result bad"}>
      <h3>{right ? "✓ Answered correctly" : "✕ Answered wrongly"}</h3>
      <p>{trace.replies["nova-micro"]}</p>
      <p className="why">{why}</p>
    </div>
  );
}
