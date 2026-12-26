// Never persist private feed payloads. Each mounted reader owns one small cache.
export function viewKey(
  page: string,
  id = "",
  order = "personal",
  channel = "",
) {
  if (page === "Discover" || page === "Setup" || page === "Explore")
    return "directory";
  if (page === "Saved") return "saved";
  if (!["Home", "Studio", "Liked", "Feed"].includes(page)) return "account";
  return JSON.stringify([
    page === "Studio" ? "Home" : page,
    id,
    order,
    channel,
  ]);
}
export class ReaderSession<T> {
  private entries = new Map<string, { at: number; value: T }>();
  constructor(private now = Date.now) {}
  get(key: string) {
    const hit = this.entries.get(key);
    if (!hit || this.now() - hit.at >= 30000) {
      this.entries.delete(key);
      return;
    }
    return hit.value;
  }
  set(key: string, value: T) {
    this.entries.delete(key);
    if (this.entries.size >= 8)
      this.entries.delete(this.entries.keys().next().value!);
    this.entries.set(key, { at: this.now(), value });
  }
  clear() {
    this.entries.clear();
  }
}
export type Reaction = {
  op: "react";
  kind: "liked" | "saved" | "less" | "hidden";
  id: string;
  scope: string;
  on: boolean;
};
export function pendingReaction(body: object): body is Reaction {
  return (
    "op" in body &&
    body.op === "react" &&
    "kind" in body &&
    ["liked", "saved", "less"].includes(String(body.kind)) &&
    "id" in body &&
    "on" in body
  );
}
export function reflect<
  T extends { liked: string[]; saved: string[]; less?: string[] },
>(history: T, change: Reaction): T {
  const { kind, id, on } = change;
  if (kind === "hidden") return history;
  const next = { ...history };
  const list = (history[kind] ?? []).filter((item) => item !== id);
  next[kind] = on ? [...list, id] : list;
  if (on && kind === "liked")
    next.less = next.less?.filter((item) => item !== id);
  if (on && kind === "less")
    next.liked = next.liked.filter((item) => item !== id);
  return next;
}
