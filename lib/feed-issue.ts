import { schema, type Config } from "./model";

// The editor and its sticky footer report the same, actionable error.
export function feedIssue(config: Config): string {
  const result = schema.safeParse(config);
  if (result.success)
    return config.strict && !config.topics.length
      ? "Add a topic for exact matching."
      : "";
  const issue = result.error.issues[0],
    field = issue.path[0];
  switch (field) {
    case "name":
      return config.name.trim()
        ? "Use 55 characters or fewer for the name."
        : "Enter a feed name.";
    case "description":
      return "Use up to 160 characters for the description.";
    case "weights":
      return "Increase at least one ranking weight.";
    case "sources":
      return "Choose at least one source.";
    case "topics":
    case "required":
    case "exclude":
      if (issue.path.length > 1)
        return "Keep each topic or phrase to 50 characters.";
      return field === "topics"
        ? "Choose up to 8 topics."
        : field === "exclude"
          ? "Use up to 12 excluded phrases."
          : "Use up to 12 required phrases.";
    case "cover":
    case "art":
      return "Choose a different cover.";
    default:
      return "Review your advanced settings.";
  }
}
