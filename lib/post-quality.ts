import { tokens } from "./topics";
// Some promoted repositories use an explicit-content generator as a search ad.
// Keep moderation tools and ordinary technical material eligible.
export function repositoryAd(text: string) {
  return (
    /\b(?:nsfw|porn(?:ographic)?)\b/i.test(text) &&
    /\b(?:generator|undress|deepfake)\b/i.test(text) &&
    !/\b(filter|detector|moderation|classifier|detection)\b/i.test(text)
  );
}
// Filter only strong spam patterns. Short titles, ordinary links, and
// discussions of these tactics are useful posts in their own right.
export function lowSignal(source: string, text: string) {
  if (source === "GitHub" && repositoryAd(text)) return true;
  const plain = text.normalize("NFKC").replace(/\s+/g, " ").trim();
  if (
    /^(?:please |just )?(?:follow (?:me )?for (?:a )?follow|like (?:for|4) like|follow back|f4f|l4l)[\s!,.]*$/i.test(
      plain,
    )
  )
    return true;
  const tags = plain.match(/#[\p{L}\p{N}_]+/gu) ?? [];
  const urls = plain.match(/https?:\/\/[^\s]+/gi) ?? [];
  if (tags.length < 5 && !urls.length) return false;
  const words = tokens(
    plain.replace(/https?:\/\/\S+|[#@][\p{L}\p{N}_]+/giu, ""),
  );
  if (tags.length >= 7 && words.length <= 3) return true;
  if (urls.length >= 3 && new Set(urls).size === 1 && words.length < 6)
    return true;
  if (!urls.length) return false;
  const pitch =
    /\b(?:buy now|claim (?:your )?(?:free )?(?:prize|reward|airdrop)|use (?:my |our )?(?:promo |discount |referral )?code|dm (?:me )?to (?:earn|claim)|join (?:my |our )?(?:telegram|whatsapp))\b/i;
  return (
    pitch.test(plain) &&
    (tags.length >= 5 ||
      (words.length <= 9 &&
        !/\b(?:avoid|warning|beware|scam|fraud|beware of)\b/i.test(plain)))
  );
}

export function postQuality(title: string, body: string) {
  const linked = /https?:\/\//.test(body),
    spam = (body.match(/https?:\/\//g) ?? []).length > 3;
  const promo =
    /\b(join (?:our|the) (?:free )?live show|use (?:my |our )?(?:promo |discount )?code|buy now|sign up today|limited time offer)\b/i.test(
      title + " " + body,
    );
  // Quality is a text signal, not a truth or publisher rating. A shared
  // URL alone should never beat a useful answer from a smaller creator.
  const prose = title + " " + body.replace(/https?:\/\/\S+/g, "");
  const contentWords = tokens(prose);
  const distinct = new Set(contentWords).size;
  const repetitive =
    (contentWords.length >= 10 && distinct / contentWords.length < 0.38) ||
    (prose.match(/#[\p{L}\p{N}_]+/gu)?.length ?? 0) >= 7;
  const detail = distinct >= 8 && !repetitive && !spam && !promo;
  const quality = Math.max(
    0.05,
    0.6 +
      (detail ? 0.12 : 0) -
      (repetitive ? 0.32 : 0) -
      (spam ? 0.25 : 0) -
      (promo ? 0.4 : 0),
  );
  return { quality, detail, repetitive, linked, promo, spam };
}

// Optional reader filter. Judge the post, never the account or audience size.
// A specific photo caption or a useful single link can pass with zero likes.
export function passesQuality(
  text: string,
  signal: ReturnType<typeof postQuality>,
  match: {
    tagOnly: boolean;
    discovery: boolean;
    weakMatch: boolean;
    media: boolean;
  },
) {
  if (match.discovery || match.weakMatch || signal.quality < 0.5) return false;
  const prose = text
    .normalize("NFKC")
    .replace(/https?:\/\/\S+|[#@][\p{L}\p{M}\p{N}_]+/giu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!prose && !match.media) return false;
  if (match.tagOnly && !match.media && !signal.detail) return false;
  // Avoid treating discussion or criticism of a pitch as the pitch itself.
  if (/\b(scam|beware|fraud|warning|avoid|debunked)\b/i.test(prose))
    return true;
  if (
    /\b(?:like (?:and|&) (?:share|subscribe|retweet)|(?:comment|reply) (?:yes|below|.{1,16} to (?:get|receive))|follow (?:me )?for more|repost to win|dm (?:me|us) (?:for (?:price|details|link)|to (?:order|claim))|you (?:won.t|will not) believe (?:what|how)|number \d+ will shock you)\b/i.test(
      prose,
    )
  )
    return false;
  return true;
}
