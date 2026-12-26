import type { Post } from "./content";
import { z } from "zod";

// Keep the detector and its data off the client. Cache public text only, never
// a person's choice, author, handle, or results. Edits get a new cache key.
const cache = new Map<string, string>();
let loading: Promise<typeof import("eld/extrasmall")> | undefined;
const model = () => (loading ??= import("eld/extrasmall"));

export async function validateLanguage(code?: string) {
  if (!code || code === "all") return;
  const { eld } = await model();
  z.enum(Object.values(eld.info().Languages)).parse(code);
}

export async function languageFilter(choice = "all") {
  const { eld } = await model();
  const available = new Set<string>();
  let eligible = 0;
  function matches(post: Pick<Post, "title" | "body">) {
    eligible++;
    const text = (post.title + " " + post.body)
      .slice(0, 2400)
      .replace(/(?:https?:\/\/|www\.)\S+|@[\w_]+/gi, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 1200);
    let code = cache.get(text);
    if (code === undefined) {
      const result = eld.detect(text);
      code = result.language && result.isReliable() ? result.language : "";
      if (cache.size >= 1024) cache.delete(cache.keys().next().value!);
      cache.set(text, code);
    }
    if (code) available.add(code);
    return choice === "all" || code === choice;
  }
  return {
    matches,
    summary: () => ({
      languages: [...available].sort(),
      languageMiss: choice !== "all" && eligible > 0 && !available.has(choice),
    }),
  };
}
