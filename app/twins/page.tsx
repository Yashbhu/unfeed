import { meta } from "../../lib/indexing";
import Twins from "./twins";
import "./twins.css";

export const metadata = meta(
  "/twins",
  "Are we internet twins? · Unfeed",
  "Pick three interests, make your internet ID and compare your taste with a friend. No account needed.",
  "twins",
);

export default function Page() {
  return <Twins />;
}
