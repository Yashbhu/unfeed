import { meta } from "../../lib/indexing";
import Twins from "./twins";
import "./twins.css";
import "./play.css";

export const metadata = meta(
  "/twins",
  "Are we internet twins? · Unfeed",
  "Play three quick rounds or pick your own topics. Reveal your card and compare your taste with a friend. No account needed.",
  "twins",
);

export default function Page() {
  return <Twins />;
}
