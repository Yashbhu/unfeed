import { useEffect, useState } from "react";
const split = (v: string) =>
  v
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
export function Terms({
  name,
  values,
  change,
}: {
  name: string;
  values: string[];
  change: (v: string[]) => void;
}) {
  const [raw, type] = useState(values.join(", "));
  useEffect(() => {
    if (JSON.stringify(split(raw)) !== JSON.stringify(values))
      type(values.join(", "));
  }, [values]);
  return (
    <label>
      {name}
      <input
        value={raw}
        name={name}
        autoComplete="off"
        placeholder={
          name === "Topics"
            ? "Add topics, separated by commas…"
            : "Words or phrases…"
        }
        onChange={(e) => {
          type(e.target.value);
          change(split(e.target.value));
        }}
      />
    </label>
  );
}
