import { meta } from "../../lib/indexing";
import Twins from "./twins";
import "./twins.css";
import "./play.css";

export const metadata = meta(
  "/twins",
  "Are we internet twins? · Unfeed",
  "Choose between real posts, unlock your internet mix and challenge a friend. See your match and save a feed you both helped shape.",
  "twins",
);

export default function Page() {
  return <Twins />;
}
