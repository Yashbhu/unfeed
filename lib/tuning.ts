import { z } from "zod";
import { sources } from "./platforms";

export const variables = [
  "relevance",
  "freshness",
  "affinity",
  "quality",
  "engagement",
] as const;
type Calc = (values: number[]) => number;
// A tiny bounded grammar. Inputs are normalized signals, output is an additive
// point adjustment. No property access, calls, division, or user-supplied JS.
export function compileRule(rule: string): Calc {
  if (rule.length > 160) throw Error("Use at most 160 characters.");
  if (!rule.trim()) return () => 0;
  const atoms =
    rule.toLowerCase().match(/[a-z]+|\d+(?:\.\d+)?|\.\d+|[^\s]/g) ?? [];
  if (atoms.length > 48) throw Error("Use at most 48 terms and operators.");
  let i = 0,
    used = false;
  const bound = (n: number) => Math.max(-10000, Math.min(10000, n));
  function atom(depth: number): Calc {
    if (depth > 8) throw Error("Use at most eight nested groups.");
    const part = atoms[i++];
    if (part === "-") {
      const v = atom(depth + 1);
      return (a) => -v(a);
    }
    if (part === "(") {
      const v = add(depth + 1);
      if (atoms[i++] !== ")") throw Error("Close the parentheses.");
      return v;
    }
    const k = variables.findIndex((v) => v === part);
    if (k >= 0) {
      used = true;
      return (values) => values[k];
    }
    if (part && /^\d*\.?\d+$/.test(part) && Number(part) <= 100)
      return () => Number(part);
    throw Error("Use a signal name or a number from 0 to 100.");
  }
  function multiply(depth: number) {
    let left = atom(depth);
    while (atoms[i] === "*") {
      i++;
      const prior = left,
        right = atom(depth);
      left = (a: number[]) => bound(prior(a) * right(a));
    }
    return left;
  }
  function add(depth: number) {
    let left = multiply(depth);
    while (atoms[i] === "+" || atoms[i] === "-") {
      const sign = atoms[i++] === "+" ? 1 : -1;
      const prior = left,
        right = multiply(depth);
      left = (a: number[]) => bound(prior(a) + sign * right(a));
    }
    return left;
  }
  const calculate = add(0);
  if (i !== atoms.length || !used)
    throw Error("Combine signals with +, − or * and parentheses.");
  return (values) => Math.max(-25, Math.min(25, calculate(values)));
}
export function ruleError(text: string) {
  try {
    compileRule(text);
    return "";
  } catch (e) {
    return (e as Error).message;
  }
}
const integer = (lo: number, hi: number) => z.number().int().min(lo).max(hi);
const level = integer(0, 100);
const shift = integer(-20, 20);
export const tuningSchema = z
  .object({
    weights: z
      .tuple([level, level, level, level, level])
      .refine((w) => w.some(Boolean)),
    diversity: level,
    creatorLimit: integer(1, 20),
    halfLife: integer(1, 90),
    negative: integer(0, 200),
    explore: shift,
    similarity: integer(35, 90),
    sourceBias: z.partialRecord(z.enum(sources), shift),
    topics: z
      .array(
        z
          .object({ label: z.string().trim().min(1).max(50), points: shift })
          .strict(),
      )
      .max(12)
      .refine(
        (a) => new Set(a.map((b) => b.label.toLowerCase())).size === a.length,
      ),
    rule: z
      .string()
      .max(160)
      .refine((s) => !ruleError(s)),
  })
  .strict();
export type Tuning = z.infer<typeof tuningSchema>;
// The reader saves each control as entered. Only the ranker normalizes scores.
export function withWeight(
  weights: Tuning["weights"],
  index: number,
  value: number,
) {
  const next: Tuning["weights"] = [...weights];
  next[index] = value;
  return next;
}
export const defaults: Tuning = {
  weights: [38, 18, 29, 10, 5],
  diversity: 65,
  creatorLimit: 20,
  halfLife: 14,
  negative: 100,
  explore: 0,
  similarity: 50,
  sourceBias: {},
  topics: [],
  rule: "",
};
export const previewSchema = z
  .object({
    tuning: tuningSchema,
    influence: z.enum(["light", "balanced", "strong"]),
  })
  .strict();
export type Mix = z.infer<typeof previewSchema>;
export const neighborFloor = (t?: Tuning) => ((t?.similarity ?? 50) - 12) / 100;
export function feedbackWeight(
  kind: "less" | "saved" | "liked",
  ageMs: number,
  t?: Tuning,
) {
  const signed =
    kind === "less" ? -(t?.negative ?? 100) / 100 : kind === "saved" ? 0.5 : 1;
  return signed === 0
    ? 0
    : signed * 2 ** (-Math.max(0, ageMs) / ((t?.halfLife ?? 14) * 86400000));
}
