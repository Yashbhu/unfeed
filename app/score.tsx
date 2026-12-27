import type { Ranked } from "../lib/rank";
import { signals } from "../lib/model";
export function Score({
  r,
}: {
  r: Pick<Ranked, "parts" | "adjustments" | "score" | "penalty">;
}) {
  if (!r.parts) return null;
  return (
    <div className="ufScore">
      <h3>Ranking breakdown</h3>
      <div className="ufBand">
        {r.parts.map((value, i) => (
          <i key={i} style={{ flex: value }} />
        ))}
      </div>
      {signals.map((label, i) => (
        <div className="ufLine" key={label}>
          <span>{label}</span>
          <b>+{r.parts[i].toFixed(1)}</b>
        </div>
      ))}
      {Object.entries(r.adjustments ?? {}).map(
        ([k, v]) =>
          v !== 0 && (
            <div className="ufLine" key={k}>
              <span>{k}</span>
              <b>
                {v > 0 ? "+" : ""}
                {v.toFixed(1)}
              </b>
            </div>
          ),
      )}
      <div className="ufLine">
        <span>Diversity</span>
        <b>
          {r.penalty > 0 ? "−" : ""}
          {r.penalty.toFixed(1)}
        </b>
      </div>
      <div className="ufLine">
        <strong>Final points</strong>
        <b>{(r.score - r.penalty).toFixed(1)}</b>
      </div>
    </div>
  );
}
