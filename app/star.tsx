const ink = "#161419",
  white = "#fffbea";
export function Star({
  x,
  y,
  s = 1,
  c = white,
}: {
  x: number;
  y: number;
  s?: number;
  c?: string;
}) {
  return (
    <path
      transform={"translate(" + x + " " + y + ") scale(" + s + ")"}
      d="M0-25 Q3-4 21 0 Q4 3 0 25 Q-3 4-21 0 Q-3-3 0-25Z"
      fill={c}
      stroke={ink}
      strokeLinejoin="round"
      strokeWidth="3.4"
    />
  );
}
