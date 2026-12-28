import { reuseMinutes, unclaimed, worklist, type Limits } from "./sync-plan";
import { db } from "./db";
import {
  endpoint,
  paidSources as sources,
  defaultSources,
  type PaidSource as Source,
} from "./platforms";
import { platforms } from "./platforms";
import { indexCatalog } from "./catalog";
import { ingest } from "./import";
import { randomUUID } from "node:crypto";
import { z } from "zod";
// All budget amounts in microdollars. Keep full reservation even after failure.
export function workerSources(value?: string): Source[] {
  if (!value?.trim() || value.trim().toLowerCase() === "all") {
    // Put the user-requested publications in the first batch, alongside the
    // original networks. Further slots rotate across the rest of the catalog.
    return [
      ...new Set<Source>(["Instagram", "Substack", "Medium", ...sources]),
    ];
  }
  return z
    .array(z.enum(sources))
    .min(1)
    .max(sources.length)
    .parse([...new Set(value.split(",").map((v) => v.trim()))]);
}
export function cost(s: Source, n: number) {
  if (!Number.isInteger(n) || n < 1 || n > 20) throw Error("Invalid cap");
  return platforms[s].price * n + platforms[s].fee;
}
export const startsPerMinute = 6;
export function batches(selected: readonly Source[], n: number) {
  const list = [...new Set(selected)];
  if (!list.length) throw Error("No sources selected");
  const plans = [];
  for (let i = 0; i < list.length; i += startsPerMinute) {
    const group = list.slice(i, i + startsPerMinute);
    const micros = group.reduce((sum, source) => sum + cost(source, n), 0);
    plans.push({ sources: group, rowsPerSource: n, micros });
  }
  return plans;
}

export function parameters(
  source: Source,
  topic: string,
  n: number,
  now = Date.now(),
): Record<string, string | string[] | number> {
  cost(source, n);
  if (!/^[\p{L}\p{N} ]{2,70}$/u.test(topic) || topic.trim().length < 2)
    throw Error("Use a short plain topic");
  const cfg = platforms[source];
  const term = source === "Instagram" ? topic.replace(/\s+/g, "") : topic;
  if (source === "Instagram" && !/^[\p{L}\p{N}_]{2,70}$/u.test(term))
    throw Error("Invalid hashtag");
  return {
    [cfg.field]: cfg.array ? [term] : term,
    [cfg.limit ?? "maxResults"]: n,
    ...(source === "Reddit" ? { sortBy: "top", timeRange: "week" } : {}),
    ...(source === "YouTube"
      ? {
          onlyVideosNewerThan: new Date(now - 30 * 86400000)
            .toISOString()
            .slice(0, 10),
        }
      : {}),
    ...(cfg.includeDomains ? { includeDomains: [...cfg.includeDomains] } : {}),
  };
}

const dailyLimit = () =>
  z.coerce
    .number()
    .int()
    .min(0)
    .max(250000)
    .parse(process.env.UNFEED_DAILY_MICROS ?? 0);

// This read-only estimate lets the planner bypass unaffordable work before
// any provider requests. The locked reservation is always authoritative.
export async function availableMicros() {
  const daily = dailyLimit();
  if (!daily) return 0;
  const {
    rows: [budget],
  } = await db.query(
    `select
    case when bool_or(status='overrun') then 0 else greatest(0,least(
      250000-coalesce(sum(reserved),0),
      $1::int-coalesce(sum(reserved) filter(where created >= (date_trunc('day',now() at time zone 'utc') at time zone 'utc')),0)
    )) end::int remaining from runs`,
    [daily],
  );
  return budget.remaining as number;
}
export async function reserve(
  s: Source,
  query: string,
  limit: number,
  slot: string,
) {
  return (await reserveRun(s, query, limit, slot))?.id;
}
type Auto = { starter: string; shared?: boolean };
async function reserveRun(
  s: Source,
  query: string,
  limit: number,
  slot: string,
  scheduled?: Auto & {
    target: number;
    schema: unknown;
    cycle: string;
  },
) {
  const daily = dailyLimit();
  const c = await db.connect();
  try {
    await c.query("begin");
    await c.query("select pg_advisory_xact_lock(152303)");
    // A different worker or a free import may have filled part of the gap
    // while we checked the schema. Never increase a quoted request.
    if (scheduled) {
      const [current] = await worklist(
        [{ source: s, topic: query, rows: scheduled.target }],
        !scheduled.shared,
        scheduled.cycle,
        scheduled.starter,
        c,
      );
      if (current.state !== "ready") {
        await c.query("rollback");
        return;
      }
      limit = Math.min(limit, current.rows - current.recent);
      checkContract(s, scheduled.schema, limit);
    }
    const res = await c.query(
      `insert into runs(id,source,query,reserved,slot,status)
 select $1,$2,$3,$4,$5,'pending' from runs
 having coalesce(sum(reserved),0)+$4::int<=250000
 and coalesce(sum(reserved) filter(where created >= (date_trunc('day',now() at time zone 'utc') at time zone 'utc')),0)+$4::int <= $6
 and count(*) filter(where status='overrun')=0
 and count(*) filter(where provider='mindcase' and created>now()-interval '1 minute')<${startsPerMinute}
 and ${unclaimed}
 and ($8::text is null or (
   count(*) filter(where left(slot,length($8))=$8)<${startsPerMinute}
   and count(*) filter(where left(slot,length($8))=$8 and query<>$3)=0))
 on conflict(slot) do nothing returning id`,
      [
        randomUUID(),
        s,
        query,
        cost(s, limit),
        slot,
        daily,
        reuseMinutes(s),
        /^(?:cycle|scheduled)[0-9]+/.exec(slot)?.[0] ?? null,
      ],
    );
    await c.query("commit");
    return res.rows[0]
      ? { id: res.rows[0].id as string, rows: limit }
      : undefined;
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    c.release();
  }
}
export async function refresh(
  key: string,
  topic: string,
  slot: string,
  cap: number,
  recover?: string,
  selected: readonly Source[] = defaultSources,
  limits: Limits = {},
  auto?: Auto,
) {
  const deadline = AbortSignal.timeout(270000);
  async function api(
    path: string,
    body?: object,
    id?: string,
    retry = true,
  ): Promise<any> {
    const r = await fetch("https://api.mindcase.co/v1/" + path, {
      redirect: "error",
      signal: AbortSignal.any([
        deadline,
        AbortSignal.timeout(body ? 65000 : 9000),
      ]),
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
        ...(id ? { "Idempotency-Key": id } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!r.ok) {
      await r.body?.cancel();
      const delay = Number(r.headers.get("retry-after") ?? 1);
      if (
        !body &&
        retry &&
        [429, 502, 503, 504].includes(r.status) &&
        delay >= 0 &&
        delay <= 5
      ) {
        await new Promise((resolve) =>
          setTimeout(resolve, Math.max(250, delay * 1000)),
        );
        return api(path, undefined, undefined, false);
      }
      throw Error("Mindcase HTTP " + r.status);
    }
    const reader = r.body!.getReader(),
      chunks = [];
    let bytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if ((bytes += value.length) > 4000000) {
        await reader.cancel();
        throw Error("Oversize result");
      }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString());
  }
  async function finish(
    s: Source,
    id: string,
    jid: string,
    n: number,
    job: any,
  ) {
    for (let i = 0; i < 8 && ["running", "queued"].includes(job.status); i++) {
      await new Promise((r) => setTimeout(r, 2300));
      job = await api("jobs/" + jid + "/results");
    }
    if (job.job_id && job.job_id !== jid) throw Error("Job identity mismatch");
    if (
      job.status === "completed" &&
      (job.usd_charged == null || !job.job_id || !job.agent)
    ) {
      const meta = await api("jobs/" + jid);
      if (
        meta.id !== jid ||
        meta.agent !== endpoint[s] ||
        meta.status !== "completed" ||
        meta.row_count !== job.row_count
      )
        throw Error("Inconsistent job metadata");
      job = {
        ...job,
        job_id: jid,
        agent: meta.agent,
        usd_charged: meta.usd_charged,
      };
    }
    if (job.job_id !== jid || job.agent !== endpoint[s])
      throw Error("Job identity mismatch");
    const charged = job.usd_charged == null ? NaN : Number(job.usd_charged);
    const over =
      charged > cost(s, n) / 1e6 || job.row_count > n || job.data?.length > n;
    await db.query("update runs set status=$1,charged=$2 where id=$3", [
      over ? "overrun" : job.status,
      Number.isFinite(charged) ? charged : null,
      id,
    ]);
    if (
      over ||
      job.status !== "completed" ||
      job.job_id !== jid ||
      (job.agent && job.agent !== endpoint[s]) ||
      job.truncated ||
      !Array.isArray(job.data) ||
      job.data.length !== job.row_count ||
      !Number.isFinite(charged)
    )
      throw Error(over ? "Budget overrun" : "Check job and billing in runs");
    const accepted = await ingest(s, job.data, id);
    if (accepted) {
      await indexCatalog();
      // Embedding errors cannot resubmit a billed import. The local indexer can resume separately.
      try {
        const { denseReady } = await import("./retrieve");
        if (await denseReady())
          await (await import("./embed-posts")).indexMissing();
      } catch {
        console.warn(
          "Imported posts retained. Run npm run embed to retry local indexing.",
        );
      }
    }
    console.log(s, accepted, "accepted of", job.row_count);
  }
  if (recover !== undefined) {
    const id = z.string().uuid().parse(recover);
    const row = (
      await db.query(
        "select source,job,reserved from runs where id=$1 and provider='mindcase' and status in ('pending','queued','running')",
        [id],
      )
    ).rows[0];
    if (!row) throw Error("No pending run");
    const source = z.enum(sources).parse(row.source);
    const jid = z
      .string()
      .regex(/^[a-zA-Z0-9_-]{1,120}$/)
      .parse(row.job);
    const limit =
      (row.reserved - platforms[source].fee) / platforms[source].price;
    cost(source, limit);
    const result = await api("jobs/" + jid + "/results");
    if (result.job_id && result.job_id !== jid)
      throw Error("Job identity mismatch");
    return finish(source, id, jid, limit, result);
  }
  if (!dailyLimit()) throw Error("Paid imports are disabled");
  if (selected.length > startsPerMinute || selected.length < 1)
    throw Error("Select one batch of up to six sources");
  const rowsFor = (source: Source) => limits[source] ?? cap;
  const requests = [...new Set(selected)].map((source) => {
    const rows = rowsFor(source);
    parameters(source, topic, rows);
    return { topic, source, rows };
  });
  // Even balance and schema probes are unnecessary for a cache hit.
  const plan = await worklist(
    requests,
    !!auto && !auto.shared,
    slot,
    auto?.starter,
  );
  let remaining = await availableMicros();
  const due = requests.flatMap(({ source, rows: target }) => {
    const job = plan.find((j) => j.source === source && j.state === "ready");
    if (!job) return [];
    const rows = auto ? target - job.recent : target;
    const amount = cost(source, rows);
    if (amount > remaining) return [];
    remaining -= amount;
    return [{ source, rows, target }];
  });
  if (!due.length) return;
  const balance = await api("balance");
  if (
    !Number.isFinite(balance.usd_remaining) ||
    Math.floor(balance.usd_remaining * 1e6) <
      due.reduce((sum, j) => sum + cost(j.source, j.rows), 0)
  )
    throw Error("Insufficient or unknown balance");
  const failed: Source[] = [];
  for (const { source: s, rows: n, target } of due) {
    try {
      const path = "data/" + endpoint[s];
      const schema = await api(path);
      checkContract(s, schema, n);
      const params = parameters(s, topic, n);
      if (Object.keys(params).some((k) => !schema.parameters[k]))
        throw Error("Review schema and price");
      const reservation = await reserveRun(
        s,
        topic,
        n,
        slot + s,
        auto && { ...auto, target, schema, cycle: slot },
      );
      if (!reservation) {
        console.log(s, "skipped (duplicate slot, budget or rate limit)");
        continue;
      }
      const { id, rows } = reservation;
      const job = await api(
        path + "/run?wait=true",
        { params: rows === n ? params : parameters(s, topic, rows) },
        id,
      );
      const jid = z
        .string()
        .regex(/^[a-zA-Z0-9_-]{1,120}$/)
        .parse(job.job_id);
      await db.query("update runs set job=$1 where id=$2", [jid, id]);
      await finish(s, id, jid, rows, job);
    } catch (error) {
      // A changed contract blocks its own source. Other independent sources
      // in this automatic batch can still pass their own checks.
      if (
        auto &&
        error instanceof Error &&
        error.message.startsWith("Review schema and price")
      ) {
        failed.push(s);
        continue;
      }
      if (
        deadline.aborted ||
        !(error instanceof Error) ||
        !/^(Mindcase HTTP (404|5[0-9]{2})|Oversize result|TimeoutError|fetch failed)/.test(
          error.name === "TimeoutError" ? error.name : error.message,
        )
      )
        throw error;
      failed.push(s);
    }
  }
  if (failed.length)
    throw Error(
      "Source unavailable, check reserved jobs before next run: " +
        failed.join(", "),
    );
}

// New endpoints require an unambiguous search mode and matching row cap,
// response columns and pricing before a reservation can be made.
export function checkContract(s: Source, schema: any, n = 1) {
  const {
    field,
    limit: cap = "maxResults",
    required,
    mode,
    price,
    fee,
    array,
    singleMode,
    includeDomains,
  } = platforms[s];
  cost(s, n);
  const p = schema?.parameters;
  const modes = schema?.input_modes;
  // A null modes field is a distinct published contract. Do not infer that
  // a missing mode on a multi-mode endpoint is a free default search.
  const matches = Array.isArray(modes)
    ? modes.filter((m: any) =>
        mode ? m.id === mode : m.fields?.includes(field),
      )
    : [];
  const chosen = matches[0];
  const flat = s === "LinkedIn" ? 1000 : fee;
  const modeOk = singleMode
    ? modes === null && !flat
    : matches.length === 1 &&
      (chosen.fields?.includes(field) || chosen.optional?.includes(field)) &&
      (chosen.optional?.includes(cap) ||
        (s === "LinkedIn" && p?.[cap]?.primary === true)) &&
      (chosen.price_per_page ?? 0) * 1e6 === flat &&
      (!flat || chosen.flat === true);
  if (
    !modeOk ||
    schema.price_from ||
    schema.flat_fee ||
    schema.deprecated ||
    schema.retired ||
    schema.billing_model !== "per_record" ||
    schema.group + "/" + schema.slug !== endpoint[s] ||
    schema.price_per_record * 1e6 !== price ||
    (schema.price_per_page ?? 0) !== 0 ||
    p?.[field]?.type !== (array ? "array" : "string") ||
    (array && p[field].items && p[field].items.type !== "string") ||
    p[cap]?.type !== "integer" ||
    p[cap]?.limit !== "results" ||
    n < (p[cap].min ?? 0) ||
    n > (p[cap].max ?? 20) ||
    (includeDomains &&
      (p.includeDomains?.type !== "array" ||
        p.includeDomains?.items?.type !== "string")) ||
    !required?.every((k) =>
      schema.output_schema?.some((o: { apiField: string }) => o.apiField === k),
    )
  )
    throw Error("Review schema and price for " + s);
}
