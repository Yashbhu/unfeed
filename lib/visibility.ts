// Static SQL fragments only. Aliases and parameter positions are never supplied by a client.
export function feedVisible(
  viewer: "$1" | "$2" | "reader.id::text",
  alias: "a" | "p" = "a",
  author: "u" | "creator" | "parent_author" = "u",
) {
  return `((${alias}.public or ${alias}.owner=${viewer})
 and not exists(select from removed where target=${alias}.id or target='@'||${author}.handle)
 and not exists(select from subscriptions s where s.mode='block' and
 ((s.person=${viewer} and s.curator=${author}.id) or
 (s.person=${author}.id::text and s.curator::text=${viewer}))))`;
}
