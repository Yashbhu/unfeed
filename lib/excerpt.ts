// Keep canonical text intact. In excerpts, show the readable label for a
// Reddit markdown link, and keep a full link when it is the whole post.
export function excerpt(body: string) {
  const text = body
    .replace(/\[([^\]\n]{1,500})\]\(\s*https?:\/\/[^\s)]+(?:\)|$)/giu, "$1")
    .replace(/\s*https?:\/\/t\.co\/\w+\s*$/u, "")
    .trim();
  return text || body.trim();
}
