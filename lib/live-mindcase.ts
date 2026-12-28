import { db } from "./db";
import { normalizedPosts } from "./import";
import {
  checkContract,
  cost,
  mindcaseClient,
  parameters,
  resolveJob,
} from "./mindcase";
import {
  endpoint,
  paidSources,
  type PaidSource,
  type Source,
} from "./platforms";
import { isAccountViewer } from "./person";
import { configuredLookups } from "./topic-feeds";
import { fillTopics, type SearchReport } from "./topic-search";
import { safeKeyword } from "./topics";

function dailyLimit() {
  const daily = Number(process.env.UNFEED_LIVE_MICROS);
  return process.env.MINDCASE_API_KEY?.trim() &&
    Number.isSafeInteger(daily) &&
    daily > 0
    ? Math.min(21200, daily)
    : 0;
}
export const liveEnabled = () => dailyLimit() > 0;
export function lookupSources(): Source[] {
  return [
    ...new Set<Source>([
      ...configuredLookups(),
      ...(liveEnabled() ? paidSources : []),
    ]),
  ];
}

type Quote = {
  ticket: string | null;
  network: PaidSource;
  keyword: string;
  digest: string;
  remaining: number;
  amount: number;
};

async function finish(
  ticket: string,
  jid: string,
  state: string,
  charge: number | null,
  items: unknown[] = [],
) {
  const {
    rows: [result],
  } = await db.query<{ added: number }>(
    "select unfeed_live_finish($1,$2,$3,$4,$5::jsonb) added",
    [ticket, jid, state, charge, JSON.stringify(items)],
  );
  return result.added;
}

async function paidLookup(
  person: string,
  scope: string,
  only?: Source[],
): Promise<SearchReport> {
  const report: SearchReport = { checked: [], failed: [], added: 0 };
  const eligible = paidSources.filter((s) => !only || only.includes(s));
  const daily = dailyLimit();
  const key = process.env.MINDCASE_API_KEY?.trim();
  if (!key || !daily || !eligible.length || !isAccountViewer(person))
    return report;

  const plan = async (q?: Quote) =>
    (
      await db.query<Quote>(
        "select * from unfeed_live_claim($1,$2,$3,$4,$5,$6,$7)",
        [
          person,
          scope,
          eligible,
          daily,
          q?.network ?? null,
          q?.digest ?? null,
          q?.remaining ?? 3,
        ],
      )
    ).rows;
  const due = await plan();
  if (!due.length) return report;

  const deadline = AbortSignal.timeout(24000);
  const api = mindcaseClient(key, deadline);
  const balance = await api("balance");
  let available = Number.isFinite(balance.usd_remaining)
    ? Math.floor(balance.usd_remaining * 1e6)
    : 0;
  const checked = await Promise.allSettled(
    due.map(async (q) => {
      const { network: s, keyword, remaining: n } = q;
      if (
        !eligible.includes(s) ||
        !safeKeyword(keyword) ||
        q.amount !== cost(s, n) ||
        available < q.amount
      )
        throw Error("Invalid quote or insufficient funds");
      available -= q.amount;
      const path = "data/" + endpoint[s];
      const schema = await api(path);
      checkContract(s, schema, n);
      if (
        Object.keys(parameters(s, keyword, n)).some(
          (k) => !schema.parameters[k],
        )
      )
        throw Error("Unexpected parameters");
      deadline.throwIfAborted();
      const [claim] = await plan(q);
      if (!claim?.ticket) return;
      const { ticket, remaining: limit } = claim;
      if (
        claim.network !== s ||
        claim.keyword !== keyword ||
        claim.amount !== cost(s, limit) ||
        limit > n
      )
        throw Error("Quote changed");
      checkContract(s, schema, limit);
      // A timeout is ambiguous. Never replay a charge or release its reservation.
      const job = await api(
        path + "/run?wait=true",
        { params: parameters(s, keyword, limit) },
        ticket,
      );
      const jid = job.job_id;
      if (typeof jid !== "string" || !/^[a-zA-Z0-9_-]{1,120}$/.test(jid))
        throw Error("Missing job identity");
      await finish(ticket, jid, "pending", null);
      const result = await resolveJob(api, s, jid, job);
      const billed =
        result.usd_charged == null ? NaN : Number(result.usd_charged);
      const over =
        billed > claim.amount / 1e6 ||
        result.row_count > limit ||
        result.data?.length > limit;
      if (
        over ||
        result.status !== "completed" ||
        result.truncated ||
        !Number.isFinite(billed) ||
        billed < 0 ||
        !Array.isArray(result.data) ||
        result.data.length !== result.row_count
      ) {
        if (over || !["running", "queued"].includes(result.status))
          await finish(
            ticket,
            jid,
            over ? "overrun" : "failed",
            Number.isFinite(billed) ? billed : null,
          );
        throw Error("Unverified result");
      }
      const items = [...normalizedPosts(s, result.data).values()];
      const added = await finish(ticket, jid, "completed", billed, items);
      report.added += added;
      if (!report.checked.includes(s)) report.checked.push(s);
    }),
  );
  checked.forEach((r, i) => {
    if (r.status === "rejected") {
      report.failed.push(due[i].network);
      console.warn("Mindcase check unavailable", due[i].network);
    }
  });
  return report;
}

// Only explicit builds, searches and manual refreshes can initiate a live job.
// The second provider pass reads coverage again after receipts commit.
export async function searchTopics(
  person: string,
  scope: string,
  only?: Source[],
  advancing = false,
  explicit = true,
) {
  if (!explicit || advancing || !liveEnabled())
    return fillTopics(person, scope, only, advancing);
  // A one-time search already missed the shared index. Try the free
  // adapters before quoting a job, and stop on a verified import.
  const once = scope.startsWith("once:");
  const direct = once ? await fillTopics(person, scope, only) : undefined;
  if (direct?.added) return direct;
  let first: SearchReport | undefined;
  try {
    first = await paidLookup(person, scope, only);
  } catch {
    console.warn("Mindcase lookup unavailable");
  }
  const next = direct ?? (await fillTopics(person, scope, only, false, 3));
  if (!first) return next;
  const checked = [...new Set([...first.checked, ...next.checked])];
  return {
    ...next,
    checked,
    added: first.added + next.added,
    failed: [...new Set([...first.failed, ...next.failed])].filter(
      (s) => !checked.includes(s),
    ),
  };
}
