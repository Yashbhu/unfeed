// PostgreSQL's default parser treats slashes, handles and filenames as
// single lexemes. Index the same word boundaries as the feed matcher too.
// Only fixed SQL aliases are accepted. Never interpolate a user's query.
export function contentWords(field: "data" | "p.data") {
  return `to_tsvector('simple',regexp_replace(
    coalesce(${field}->>'title','')||' '||coalesce(${field}->>'body','')||' '||coalesce(${field}->>'community',''),
    '[^[:alnum:]]+', ' ', 'g'))`;
}
