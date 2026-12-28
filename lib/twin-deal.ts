import { keyOf, lane, mixLimit } from "./twins";
import type { Taste } from "./twins";
import type { PickPost } from "./twin-library";

export type Choice = { topic: string; rival?: string };
export type Option = { topic: string; post?: PickPost };
export type Hand = [Option, Option];

function tie(label: string, seed: number) {
  let n = seed;
  for (const c of label) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  return (n >>> 0) / 4294967296;
}

// Draw a familiar option and a discovery. Feedback changes the next deal on
// the device. The order of a replay must not depend on the winner of a pair.
export function deal(
  pool: PickPost[],
  choices: Choice[],
  discarded: string[],
  seed: number,
  friend?: Taste,
  previous: string[] = [],
): Hand | undefined {
  const picked = new Set(choices.map((c) => keyOf(c.topic)));
  const used = new Set([
    ...picked,
    ...discarded.map(keyOf),
    ...choices.flatMap((c) => (c.rival ? [keyOf(c.rival)] : [])),
  ]);
  const turn = choices.length;
  const rival = friend?.rivals?.[turn];
  if (friend && rival) {
    const tags = [friend.picks[turn], rival].sort();
    if (
      tags.every(
        (t) =>
          !picked.has(keyOf(t)) &&
          !discarded.some((d) => keyOf(d) === keyOf(t)),
      )
    ) {
      if (tie(tags.join("/"), seed) > 0.5) tags.reverse();
      const asOption = (topic: string) => ({
        topic,
        post: pool.find((p) => keyOf(p.topic) === keyOf(topic)),
      });
      return [asOption(tags[0]), asOption(tags[1])];
    }
  }
  const candidates = pool.filter((p) => !used.has(keyOf(p.topic)));
  const lastGame = new Set(previous.map(keyOf));
  const recent = choices
    .slice(-3)
    .map((c) => lane(c.topic)?.label)
    .filter(Boolean);
  function score(p: PickPost, first?: PickPost) {
    const label = lane(p.topic)?.label;
    const close = label && recent.includes(label);
    return (
      tie(p.url, seed) -
      (lastGame.has(keyOf(p.topic)) ? 3 : 0) +
      (p.image?.length ? 0.65 : 0) +
      (label?.length ? 0.55 : 0) +
      (first
        ? (first.source !== p.source ? 1.1 : 0) -
          (label && label === lane(first.topic)?.label ? 2 : 0) -
          (close ? 1 : 0)
        : close
          ? 2
          : 0)
    );
  }
  const a = candidates.sort((x, y) => score(y) - score(x))[0];
  if (!a) return;
  const b = candidates
    .filter((p) => keyOf(p.topic) !== keyOf(a.topic) && p.url !== a.url)
    .sort((x, y) => score(y, a) - score(x, a))[0];
  if (!b) return;
  const left = { topic: a.topic, post: a },
    right = { topic: b.topic, post: b };
  return tie(String(turn), seed) > 0.5 ? [left, right] : [right, left];
}

// Existing Unfeed algorithms hold eight topics. Prioritize shared picks,
// then alternate so neither side can fill every remaining slot.
export function feedTopics(left: string[], right: string[] = []) {
  const common = new Set(right.map(keyOf));
  const ordered = left.filter((t) => common.has(keyOf(t)));
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    if (left[i]) ordered.push(left[i]);
    if (right[i]) ordered.push(right[i]);
  }
  return [...new Map(ordered.map((t) => [keyOf(t), t])).values()].slice(
    0,
    mixLimit,
  );
}
