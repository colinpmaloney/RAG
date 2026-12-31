import type { Candidate, SearchResult, Trace } from "@/lib/types";
import { shortTitle } from "@/lib/types";
import { roleOf } from "./PipelineChart";

type Props = {
  trace: Trace;
  active: number;
  /** Set while the badges fly to the chart, when this is only decoration. */
  leaving: boolean;
  onHover: (chunk: number | null) => void;
  onPin: (chunk: number) => void;
};

/** The first stage: what each search found on its own. */
export default function SearchLists({ trace, active, leaving, onHover, onPin }: Props) {
  const shortlist = new Map(trace.candidates.map((c) => [c.chunk, c]));

  const list = (key: "semantic" | "keyword", title: string, hint: string) => {
    const results = trace.searches[key];
    const listed = new Set(results.map((r) => r[0]));
    // Evidence this search ranked too low to be listed is shown underneath.
    const buried = trace.candidates
      .filter((c) => c.quotes.length && !listed.has(c.chunk))
      .sort((a, b) => a[key][0] - b[key][0])[0];

    const row = (rank: number, [chunk, , article, section]: SearchResult) => {
      const candidate: Candidate | undefined = shortlist.get(chunk);
      const content = (
        <>
          <b data-dot={candidate && `${key}-${chunk}`}>{rank}</b>
          <span>
            {shortTitle(article)}
            <small>{candidate?.quotes.length ? "Has the evidence" : section}</small>
          </span>
        </>
      );
      return (
        <li key={chunk} className={candidate ? roleOf(candidate) : "out"}>
          {candidate ? (
            <button
              aria-pressed={chunk === active}
              onPointerEnter={(e) => e.pointerType === "mouse" && onHover(chunk)}
              onClick={() => onPin(chunk)}
            >
              {content}
            </button>
          ) : (
            <div>{content}</div>
          )}
        </li>
      );
    };

    return (
      <div>
        <h3>{title}</h3>
        <p>{hint}</p>
        <ol onPointerLeave={() => onHover(null)}>
          {results.map((r, i) => row(i + 1, r))}
          {buried && (
            <>
              <li className="gap" aria-hidden="true">⋮</li>
              {row(buried[key][0], [buried.chunk, buried[key][1], buried.article, buried.section, buried.fused])}
            </>
          )}
        </ol>
      </div>
    );
  };

  return (
    <div className={leaving ? "searches leaving" : "searches"} inert={leaving}>
      {list("semantic", "By meaning", "Embedding similarity")}
      {list("keyword", "By keywords", "BM25 word matching")}
    </div>
  );
}
