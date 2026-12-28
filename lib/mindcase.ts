import { endpoint, platforms, type PaidSource as Source } from "./platforms";
export function cost(s: Source, n: number) {
  if (!Number.isInteger(n) || n < 1 || n > 20) throw Error("Invalid cap");
  return platforms[s].price * n + platforms[s].fee;
}
export const startsPerMinute = 6;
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

export function mindcaseClient(key: string, deadline: AbortSignal) {
  async function api(
    path: string,
    body?: object,
    id?: string,
    retry = true,
  ): Promise<any> {
    const r = await fetch("https://api.mindcase.co/v1/" + path, {
      redirect: "error",
      cache: "no-store",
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

  return api;
}
export async function resolveJob(
  api: ReturnType<typeof mindcaseClient>,
  s: Source,
  jid: string,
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
  return job;
}
