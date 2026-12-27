import { base, type Config } from "../lib/model";
export const presets: { label: string; weights: Config["weights"] }[] = [
  { label: "Balanced", weights: base.weights },
  { label: "Fresh first", weights: [45, 100, 10, 15, 5] },
  { label: "Popular", weights: [60, 25, 10, 30, 100] },
];
