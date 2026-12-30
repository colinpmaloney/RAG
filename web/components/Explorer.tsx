"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Corpus, Model, Question, QuestionType, Trace } from "@/lib/types";
import { K, TYPE_NAMES } from "@/lib/types";
import CorpusMap from "./CorpusMap";
import PipelineChart from "./PipelineChart";
import Passage from "./Passage";
import Replies from "./Replies";
import Scoreboard from "./Scoreboard";

const STAGES = [
  {
    name: "Search",
    text: "Two searches rank all 650 chunks. Embeddings compare meaning, so they cope with rewording. BM25 counts shared words, so it catches exact names and numbers.",
  },
  {
    name: "Fuse",
    text: "The two scores are on different scales, so reciprocal rank fusion ignores them and combines each chunk's positions. The best 20 go through.",
  },
  {
    name: "Rerank",
    text: "A cross-encoder reads the question together with each of the 20 chunks and puts them in a new order. Only the top 5 are sent to the model.",
  },
];
const STEP_MS = 1400;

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
  const [pinned, setPinned] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const cache = useRef(new Map([[first.id, first]]));
  const top = useRef<HTMLElement>(null);
  const list = useRef<HTMLUListElement>(null);

  const play = useCallback(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setStage(STAGES.length);
      return;
    }
    setStage(1);
    setPlaying(true);
  }, []);

  const select = useCallback((next: number) => {
    setId(next);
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
      fetch(`traces/${id}.json`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then(show)
        .catch(() => current && setFailed(true));
    }
    return () => {
      current = false;
    };
  }, [id, trace.id, play]);

  useEffect(() => {
    if (!playing) return;
    if (stage >= STAGES.length) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setStage((s) => s + 1), STEP_MS);
    return () => clearTimeout(timer);
  }, [playing, stage]);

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
                  {!q.correct["nova-micro"] && <em>✕ Wrong</em>}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="stage">
          <h2 aria-live="polite">{question.question}</h2>
          <p className="outcome">{outcome(question)}</p>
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
                    setStage(i + 1);
                  }}
                >
                  {s.name}
                </button>
              ))}
            </div>
            <button className="play" onClick={play} disabled={playing}>
              Play the stages
            </button>
          </div>
          <p className="explain">{STAGES[stage - 1].text}</p>

          <PipelineChart
            candidates={candidates}
            stage={stage}
            active={active.chunk}
            onHover={setHovered}
            onPin={setPinned}
          />
          <ul className="legend">
            <li><i className="evidence" />Contains the evidence</li>
            <li><i className="sent" />Sent to the model (top {K})</li>
            <li><i className="rest" />Shortlisted, then dropped</li>
          </ul>
        </div>

        <Passage candidate={active} />
      </section>

      <Replies trace={trace} question={question} models={models} />
      <CorpusMap corpus={corpus} candidates={candidates} question={question.question} />
      <Scoreboard
        questions={questions}
        models={models}
        selected={id}
        onSelect={(next) => {
          select(next);
          top.current?.scrollIntoView();
        }}
      />
    </>
  );
}

function outcome(q: Question): string {
  const kind = TYPE_NAMES[q.type];
  if (q.hit === null) {
    return `${kind}: the articles don't say, so the right reply is to refuse.`;
  }
  const right = q.correct["nova-micro"];
  if (!q.hit) {
    return `${kind}: the top ${K} are missing evidence, and Nova Micro answered ${right ? "correctly anyway" : "wrongly"}.`;
  }
  return right
    ? `${kind}: the evidence was found and Nova Micro answered correctly.`
    : `${kind}: the evidence was found, but Nova Micro still got it wrong.`;
}
