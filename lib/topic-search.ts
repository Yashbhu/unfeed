import { db } from "./db";
import {
  configuredLookups,
  fetchTopic,
  type TopicProvider,
} from "./topic-feeds";
import { isAccountViewer, validToken } from "./person";
import { SourceBackoff } from "./topic-feeds";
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

// Postgres resolves the reader's *current* committed topics, muted
// sources, consent, coverage and cooldowns. No arbitrary browser search route.
export async function fillTopics(
  person: string,
  scope: string,
  only?: Source[],
  target = 6,
): Promise<SearchReport> {
  const report: SearchReport = { checked: [], failed: [], added: 0 };
  const eligible = configuredLookups().filter((s) => !only || only.includes(s));
  if (!eligible.length || (!isAccountViewer(person) && !validToken(person)))
    return report;
  const { rows } = await db.query<Ticket>(
    "select * from unfeed_topic_claim($1,$2,$3,$4)",
    [person, scope, eligible, Math.min(target, 12)],
  );
  const deadline = AbortSignal.timeout(3900);
  const paused = new Set<Source>();
  async function work(rows: Ticket[]) {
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
        if (paused.has(network)) throw Error("Provider paused");
        const { proof, items } = await fetchTopic(network, keyword, deadline);
        const fresh = await unseen(items, remaining);
        const count = await finish(proof, fresh);
        report.added += count;
        if (!report.checked.includes(network)) report.checked.push(network);
      } catch (e) {
        if (e instanceof SourceBackoff) {
          paused.add(network);
          await db
            .query(
              `insert into write_window(person,started,hits) values ($1,$2,1) on conflict(person)
            do update set started=greatest(write_window.started,excluded.started)`,
              ["provider-backoff:" + network, e.until],
            )
            .catch(() => {});
        }
        await finish(null, []).catch(() => {});
        if (!report.failed.includes(network)) report.failed.push(network);
      }
    }
  }
  // One in-flight request per provider. Never retry a throttled provider in the batch.
  const groups = new Map<TopicProvider, Ticket[]>();
  for (const item of rows) {
    const group = groups.get(item.network) ?? [];
    group.push(item);
    groups.set(item.network, group);
  }
  const queues = [...groups.values()];
  async function consume() {
    for (;;) {
      const queue = queues.shift();
      if (!queue) return;
      await work(queue);
    }
  }
  await Promise.all(Array.from({ length: Math.min(groups.size, 5) }, consume));
  return report;
}
