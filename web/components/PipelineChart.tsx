"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { Candidate } from "@/lib/types";
import { K, shortTitle } from "@/lib/types";

const SHORTLIST = 20;
const CHUNKS = 650;
const TOP = 34;
const LEFT_ROW = 11; // spacing of ranks 1 to 20 in the two search panels
const TAIL = 44; // room below them for ranks 21 to 650
const PANEL = LEFT_ROW * SHORTLIST + TAIL;
const KEYWORD_TOP = TOP + PANEL + 44;
const HEIGHT = KEYWORD_TOP + PANEL + 14;
const ROW = (HEIGHT - TOP - 14) / SHORTLIST;

/** Ranks 1 to 20 are evenly spaced. The long tail below is on a log scale. */
function searchY(rank: number, panelTop: number): number {
  if (rank <= SHORTLIST) return panelTop + (rank - 0.5) * LEFT_ROW;
  const depth = Math.log(rank / SHORTLIST) / Math.log(CHUNKS / SHORTLIST);
  return panelTop + SHORTLIST * LEFT_ROW + 4 + depth * (TAIL - 8);
}
const shortlistY = (rank: number) => TOP + (rank - 0.5) * ROW;

function curve(x1: number, y1: number, x2: number, y2: number): string {
  const middle = (x1 + x2) / 2;
  return `M${x1},${y1}C${middle},${y1} ${middle},${y2} ${x2},${y2}`;
}

export function roleOf(c: Candidate): "evidence" | "sent" | "rest" {
  if (c.quotes.length) return "evidence";
  return c.rerank[0] <= K ? "sent" : "rest";
}

type Props = {
  candidates: Candidate[];
  stage: number;
  active: number;
  onHover: (chunk: number | null) => void;
  onPin: (chunk: number) => void;
};

export default function PipelineChart({ candidates, stage, active, onHover, onPin }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);

  // Measured before the first paint, so the chart never shows at the wrong size.
  useLayoutEffect(() => {
    setWidth(box.current!.clientWidth);
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  const wide = width >= 520; // room for names beside the top 5
  const x0 = 34;
  const x2 = wide ? width - 190 : width - 26;
  const x1 = x0 + (x2 - x0) * 0.54;

  // Quiet lines first, so the ones that matter are drawn over them.
  const order = { rest: 0, sent: 1, evidence: 2 };
  const drawn = [...candidates].sort(
    (a, b) =>
      Number(a.chunk === active) - Number(b.chunk === active) ||
      order[roleOf(a)] - order[roleOf(b)],
  );

  return (
    <div className="chart" ref={box}>
      <svg
        width={width}
        height={HEIGHT}
        role="group"
        aria-label="Rank of each shortlisted chunk at every stage, best at the top"
        onPointerLeave={() => onHover(null)}
      >
        {[TOP, KEYWORD_TOP].map((y) => (
          <g key={y} className="axis">
            {[1, 10, 20, 100, 650].map((rank) => (
              <text key={rank} x={x0 - 12} y={searchY(rank, y) + 3.5} textAnchor="end">
                {rank}
              </text>
            ))}
            <line
              x1={x0 - 6}
              x2={x0 + 6}
              y1={y + SHORTLIST * LEFT_ROW + 1}
              y2={y + SHORTLIST * LEFT_ROW + 1}
            />
          </g>
        ))}
        <g className="axis" data-off={stage < 2}>
          <text className="column" x={x1} y={TOP - 12} textAnchor="middle">
            Fused
          </text>
        </g>
        <g className="axis" data-off={stage < 3}>
          <text className="column" x={x2} y={TOP - 12} textAnchor={wide ? "middle" : "end"}>
            Reranked
          </text>
          <line
            className="cut"
            x1={x2 - 22}
            x2={wide ? width : x2 + 22}
            y1={TOP + K * ROW}
            y2={TOP + K * ROW}
          />
          {wide && (
            <text x={x2 + 18} y={TOP + K * ROW + 16}>
              Below here: not sent
            </text>
          )}
        </g>

        {drawn.map((c) => {
          const meaning = searchY(c.semantic[0], TOP);
          const keywords = searchY(c.keyword[0], KEYWORD_TOP);
          const fused = shortlistY(c.fused);
          const reranked = shortlistY(c.rerank[0]);
          return (
            <g
              key={c.chunk}
              className={`track ${roleOf(c)}`}
              data-active={c.chunk === active}
              role="button"
              tabIndex={0}
              aria-label={`${c.article}, ${c.section}. Meaning rank ${c.semantic[0]}, keyword rank ${c.keyword[0]}, fused ${c.fused}, reranked ${c.rerank[0]}.`}
              onPointerEnter={(e) => e.pointerType === "mouse" && onHover(c.chunk)}
              onFocus={() => onPin(c.chunk)}
              onClick={() => onPin(c.chunk)}
            >
              <g className="reveal" data-off={stage < 2}>
                <path d={curve(x0, meaning, x1, fused)} pathLength={1} />
                <path d={curve(x0, keywords, x1, fused)} pathLength={1} />
              </g>
              <g className="reveal" data-off={stage < 3}>
                <path d={curve(x1, fused, x2, reranked)} pathLength={1} />
              </g>
              <circle data-dot={`semantic-${c.chunk}`} cx={x0} cy={meaning} r={4} />
              <circle data-dot={`keyword-${c.chunk}`} cx={x0} cy={keywords} r={4} />
              <g className="node" data-off={stage < 2}>
                <circle cx={x1} cy={fused} r={10} />
                <text x={x1} y={fused + 3.5}>{c.fused}</text>
              </g>
              <g className="node" data-off={stage < 3}>
                <circle cx={x2} cy={reranked} r={10} />
                <text x={x2} y={reranked + 3.5}>{c.rerank[0]}</text>
                {wide && c.rerank[0] <= K && (
                  <text className="name" x={x2 + 18} y={reranked + 4}>
                    {shorten(`${shortTitle(c.article)}: ${c.section.split(" > ").at(-1)}`, 25)}
                  </text>
                )}
              </g>
            </g>
          );
        })}
        {/* After the lines, because some of them cross the lower label. */}
        <text className="column" x={x0 - 6} y={TOP - 12}>Meaning</text>
        <text className="column" x={x0 - 6} y={KEYWORD_TOP - 12}>Keywords</text>
      </svg>
    </div>
  );
}

function shorten(text: string, limit: number): string {
  return text.length <= limit ? text : `${text.slice(0, limit - 1).trimEnd()}…`;
}
