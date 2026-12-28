import { db } from "./db";
import { channelFeed } from "./youtube-feed";
import { safeKeyword, topicEvidence } from "./topics";
import {
  configuredLookups,
  fetchTopic,
  type TopicProvider,
} from "./topic-feeds";
import { isAccountViewer } from "./person";
import { SourceBackoff } from "./topic-feeds";
import { unseen } from "./unseen";
import type { Source } from "./platforms";

type Ticket = {
  ticket: string;
  page_cursor: string | null;
  network: TopicProvider | `News@${string}` | `YouTube@${string}`;
  keyword: string;
  remaining: number;
};
export type SearchReport = {
  checked: Source[];
  added: number;
  failed: Source[];
  continuing?: Source[];
};

// Postgres rechecks account, current preferences, mutes, coverage and quotas.
// The once: scope is for explicit, single-term Discover submissions only.
export async function fillTopics(
  person: string,
  scope: string,
  only?: Source[],
  advancing = false,
  target = 25,
): Promise<SearchReport> {
  const report: SearchReport = { checked: [], failed: [], added: 0 };
  const eligible: string[] = configuredLookups().filter(
    (s) => !only || only.includes(s),
  );
  if ((!only || only.includes("YouTube")) && !eligible.includes("YouTube"))
    eligible.push("YouTube:channels");
  if (!eligible.length || !isAccountViewer(person)) return report;
  const { rows } = await db.query<Ticket>(
    "select * from unfeed_page_claim($1,$2,$3,$4,$5)",
    [person, scope, eligible, advancing ? 100 : target, advancing],
  );
  return executeTickets(rows, false);
}

// Worker role only. Never enumerate accounts or treat reader input as an
// operator topic. Public warmups share the same web claims and page cursors.
export async function warmLibrary(
  approved: string[],
  only?: readonly Source[],
  maxPasses = 3,
) {
  if (!Number.isInteger(maxPasses) || maxPasses < 1 || maxPasses > 3)
    throw Error("Invalid public lookup budget");
  const words = [...new Set(approved.map(safeKeyword).filter(Boolean))];
  if (!words.length || words.length > 8)
    throw Error("Expected 1–8 public topics");
  const eligible: string[] = configuredLookups().filter(
    (s) => !only || only.includes(s),
  );
  if ((!only || only.includes("YouTube")) && !eligible.includes("YouTube"))
    eligible.push("YouTube:channels");
  if (!eligible.length) return [];
  const reports: SearchReport[] = [];
  for (let pass = 0; pass < maxPasses; pass++) {
    const { rows } = await db.query<Ticket>(
      "select * from unfeed_library_claim($1,$2,$3)",
      [words, eligible, pass > 0],
    );
    if (!rows.length) break;
    reports.push(await executeTickets(rows, true));
  }
  return reports;
}

async function executeTickets(rows: Ticket[], worker: boolean) {
  const report: SearchReport = { checked: [], failed: [], added: 0 };
  const deadline = AbortSignal.timeout(worker ? 18000 : 6500);
  const paused = new Set<string>();
  async function work(rows: Ticket[]) {
    for (;;) {
      const item = rows.shift();
      if (!item) return;
      const { ticket, network: provider, keyword, remaining } = item;
      const [source, desk] = provider.split("@");
      const network = source as TopicProvider;
      const finish = async (
        proof: string | null,
        items: unknown[],
        next?: string,
      ) => {
        const {
          rows: [v],
        } = await db.query<{ added: number }>(
          "select unfeed_page_finish($1,$2,$3::jsonb,$4) added",
          [ticket, proof, JSON.stringify(items), next ?? null],
        );
        return v.added;
      };
      try {
        deadline.throwIfAborted();
        if (paused.has(provider)) throw Error("Provider paused");
        const { proof, items, next } =
          network === "YouTube" && desk
            ? await matchingUploads(desk, keyword, deadline)
            : await fetchTopic(
                network,
                keyword,
                deadline,
                desk,
                item.page_cursor ?? undefined,
              );
        const fresh = await unseen(items, remaining);
        const count = await finish(proof, fresh, next);
        report.added += count;
        if (next && !report.continuing?.includes(network))
          (report.continuing ??= []).push(network);
        if (!report.checked.includes(network)) report.checked.push(network);
      } catch (e) {
        if (e instanceof SourceBackoff) {
          paused.add(provider);
          if (worker)
            await db
              .query("select unfeed_library_pause($1,$2)", [ticket, e.until])
              .catch(() => {});
          else
            await db
              .query(
                `insert into write_window(person,started,hits) values ($1,$2,1) on conflict(person)
            do update set started=greatest(write_window.started,excluded.started)`,
                ["provider-backoff:" + provider, e.until],
              )
              .catch(() => {});
        }
        if (worker)
          console.warn(
            "Public lookup unavailable",
            provider,
            e instanceof SourceBackoff
              ? "backoff"
              : e instanceof Error &&
                  "code" in e &&
                  /^[A-Z0-9]{5}$/.test(String(e.code))
                ? e.code
                : e instanceof Error
                  ? e.name
                  : "error",
          );
        await finish(null, []).catch(() => {});
        if (!report.failed.includes(network)) report.failed.push(network);
      }
    }
  }
  // One in-flight request per provider. Never retry a throttled provider in the batch.
  const groups = new Map<string, Ticket[]>();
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

// Only the channel ID goes to YouTube. The saved topic stays local.
async function matchingUploads(
  channel: string,
  term: string,
  deadline: AbortSignal,
) {
  const feed = await channelFeed(channel, deadline);
  const items = feed.items.filter(
    (post) => post.author.length <= 140 && topicEvidence(post, term),
  );
  // Topic receipts and scheduled Atom receipts have distinct validators.
  return {
    items,
    next: undefined,
    proof: feed.proof.replace(/^atom:/, "topic:"),
  };
}
