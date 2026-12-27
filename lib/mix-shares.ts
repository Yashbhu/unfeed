import type { Tuning } from "./tuning";
type Weights = Tuning["weights"];

// The ranker accepts independent weights. Round only for display or when the
// reader edits a share, leaving old recipes and exact preset ratios untouched.
function allocate(weights: Weights, budget: number): Weights {
  const total = weights.reduce((a, b) => a + b, 0);
  const shares = weights.map((w) =>
    Math.floor((w * budget) / total),
  ) as Weights;
  const order = weights
    .map((w, i) => ({ i, remainder: (w * budget) % total }))
    .sort((a, b) => b.remainder - a.remainder);
  const left = budget - shares.reduce((a, b) => a + b, 0);
  for (const { i } of order.slice(0, left)) shares[i]++;
  return shares;
}
export const sharesOf = (weights: Weights) => allocate(weights, 100);
export function withShare(
  original: Weights,
  index: number,
  percent: number,
): Weights {
  const rest: Weights = [...original];
  rest[index] = 0;
  if (rest.every((x) => !x)) {
    rest.fill(1);
    rest[index] = 0;
  }
  const adjusted = allocate(rest, 100 - percent);
  adjusted[index] = percent;
  return adjusted;
}
