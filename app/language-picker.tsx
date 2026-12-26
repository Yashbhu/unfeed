import { ChevronDown, Languages, LoaderCircle } from "lucide-react";

const names = new Intl.DisplayNames("en", { type: "language" });
export function languageName(code: string) {
  if (code === "all") return "All languages";
  // The local detector has one model for this language group.
  if (code === "ms") return "Malay / Indonesian";
  return names.of(code) ?? code;
}

export function LanguagePicker({
  available,
  value,
  pending,
  disabled,
  choose,
}: {
  available: string[];
  value: string;
  pending: boolean;
  disabled: boolean;
  choose: (code: string) => void;
}) {
  // Keep a saved filter visible even on a source with no matches.
  const codes = [...new Set([...available, value])]
    .filter((code) => code !== "all")
    .sort((a, b) => languageName(a).localeCompare(languageName(b), "en"));
  if (!codes.length) return null;
  return (
    <label
      className="languagePicker"
      data-active={value !== "all"}
      aria-busy={pending}
    >
      {pending ? <LoaderCircle aria-hidden /> : <Languages aria-hidden />}
      <span aria-hidden>{languageName(value)}</span>
      <ChevronDown aria-hidden />
      <select
        aria-label="Post language"
        value={value}
        disabled={disabled}
        onChange={(event) => choose(event.currentTarget.value)}
        title="Filter posts by language"
      >
        {["all", ...codes].map((code) => (
          <option key={code} value={code}>
            {languageName(code)}
          </option>
        ))}
      </select>
    </label>
  );
}
