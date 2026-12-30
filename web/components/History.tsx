import { history } from "@/lib/history";

const TOTAL = 56;

function Bar({ share, value }: { share: number; value: string }) {
  return (
    <div className="bar">
      <span className="track-bg">
        <i style={{ width: `${share * 100}%` }} />
      </span>
      <b>{value}</b>
    </div>
  );
}

export default function History() {
  return (
    <section className="history">
      <h2>Six setups, one test set</h2>
      <p className="lede">
        Smaller chunks ranked evidence higher but found it for fewer questions. The reranker
        fixed that, and was the biggest single gain. Hits are out of {TOTAL} questions; MRR is 1
        when the evidence always comes first.
      </p>
      <table>
        <thead>
          <tr>
            <th scope="col">Setup</th>
            <th scope="col">Evidence in the top 5</th>
            <th scope="col">MRR</th>
          </tr>
        </thead>
        <tbody>
          {history.map((h) => (
            <tr key={h.setup}>
              <th scope="row">
                {h.setup}
                <small>{h.detail}</small>
              </th>
              <td><Bar share={h.hits / TOTAL} value={String(h.hits)} /></td>
              <td><Bar share={h.mrr} value={h.mrr.toFixed(2)} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
