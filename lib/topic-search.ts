import { db } from "./db";
import {
  configuredLookups,
  fetchTopic,
  type TopicProvider,
} from "./topic-feeds";
import { isAccountViewer } from "./person";
import { unseen } from "./unseen";
import type { Source } from "./platforms";

type Ticket = {
  ticket: string;
  network: TopicProvider;
  keyword: string;
  remaining: number;
};
export type SearchReport = {
  checked: Source[];
  added: number;
  failed: Source[];
};

// Postgres resolves the signed-in user's *current* committed topics, muted
// sources, consent, coverage and cooldowns. No arbitrary browser search route.
export async function fillTopics(
  person: string,
  scope: string,
  only?: Source[],
  target = 6,
): Promise<SearchReport> {
  const report: SearchReport = { checked: [], failed: [], added: 0 };
  const eligible = configuredLookups().filter((s) => !only || only.includes(s));
  if (!eligible.length || !isAccountViewer(person)) return report;
  const { rows } = await db.query<Ticket>(
    "select * from unfeed_topic_claim($1,$2,$3,$4)",
    [person, scope, eligible, Math.min(target, 12)],
  );
  const deadline = AbortSignal.timeout(3900);
  async function work() {
    for (;;) {
      const item = rows.shift();
      if (!item) return;
      const { ticket, network, keyword, remaining } = item;
      const finish = async (proof: string | null, items: unknown[]) => {
        const {
          rows: [v],
        } = await db.query<{ added: number }>(
          "select unfeed_topic_finish($1,$2,$3::jsonb) added",
          [ticket, proof, JSON.stringify(items)],
        );
        return v.added;
      };
      try {
        deadline.throwIfAborted();
        const { proof, items } = await fetchTopic(network, keyword, deadline);
        const fresh = await unseen(items, remaining);
        const count = await finish(proof, fresh);
        report.added += count;
        if (!report.checked.includes(network)) report.checked.push(network);
      } catch {
        await finish(null, []).catch(() => {});
        if (!report.failed.includes(network)) report.failed.push(network);
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(rows.length, 4) }, work));
  return report;
}
