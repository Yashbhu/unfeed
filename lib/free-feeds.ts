import { directPublishers } from "./publishers";
import { directStories } from "./hn";
import { directVideos } from "./youtube-feed";
import { publicSources } from "./public-feeds";
import type { Source } from "./platforms";
export async function checkFreeSources(eligible: Source[]) {
  const checks: Promise<unknown>[] = [];
  if (eligible.includes("Hacker News")) checks.push(directStories());
  if (eligible.includes("YouTube")) checks.push(directVideos());
  const publishers = publicSources.filter((s) => eligible.includes(s));
  if (publishers.length)
    checks.push(
      directPublishers(publishers).then(({ failed, completed }) => {
        if (failed.length && !completed.length)
          throw Error("Publisher unavailable");
      }),
    );
  const outcomes = await Promise.allSettled(checks);
  if (outcomes.some((o) => o.status === "rejected"))
    throw Error("Free source unavailable");
}
