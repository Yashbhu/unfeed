import { meta } from "../../lib/indexing";
import Twins from "./twins";
import "./twins.css";
import "./play.css";
import "./scroll.css";

export const metadata = meta(
  "/twins",
  "Scrollmates — What’s your internet personality? · Unfeed",
  "Meet your scroll personality, choose real posts and challenge a friend. See your match and save a feed you both helped shape.",
  "twins",
);

export default function Page() {
  return <Twins />;
}
