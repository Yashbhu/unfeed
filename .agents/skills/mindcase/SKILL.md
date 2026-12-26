---
name: mindcase
description: Mindcase web data API, 260+ APIs for structured data from LinkedIn, Google Maps, Amazon, Instagram, TikTok, YouTube, job boards, quick-commerce and more. Use for any web data pull, lead list, enrichment, reviews, social posts, or product, company or people data.
---

# Mindcase: Web Data API for AI Agents

Mindcase turns a task like "employees of these 50 companies" or "coffee shops in
Austin with ratings" into clean JSON rows. 260+ APIs, one REST endpoint shape, one
prepaid wallet. No scrapers to build.

**First, get the API key.** Every run needs the user's key. If you don't have one,
ask the user for it now. No key yet? They sign up at https://console.mindcase.co,
copy the key, and paste it back. Send it as `Authorization: Bearer mk_live_...`.
Searching the catalog and reading an API's inputs need no key.

- **API base:** `https://api.mindcase.co`
- **Billing:** pay per row from a prepaid wallet. Each API states its price.
- **MCP server:** `https://mcp.mindcase.co/` (same APIs, same wallet; see the end).

## The flow

1. **Find the API:** `GET /v1/data/search?q=<the task>`
2. **Read its inputs:** `GET /v1/data/{id}`
3. **Run it:** `POST /v1/data/{id}/run?wait=true` with `{"params": {...}}`

## 1. Find the API

Send the task in plain words. A short phrase or the user's whole request pasted
as-is both work.

```bash
curl -G "https://api.mindcase.co/v1/data/search" \
  --data-urlencode "q=coffee shops in Austin with their ratings and phone numbers"
```

```json
{
  "query": "coffee shops in Austin with their ratings and phone numbers",
  "total": 126,
  "offset": 0,
  "limit": 5,
  "results": [
    {
      "id": "google-maps/places",
      "name": "Google Maps Places API",
      "description": "Search Google Maps places for address, rating, reviews, contact info, opening hours, and images",
      "unit": "places",
      "price_per_record": 0.004,
      "schema": "/v1/data/google-maps/places",
      "docs": "https://mindcase.co/api/google-maps/places.md"
    },
    { "id": "yelp/business", "...": "..." }
  ],
  "catalog": "https://mindcase.co/apis.md",
  "hint": "..."
}
```

- You get the best 5 matches, best first. Read the descriptions and pick the one
  that does the job, not just the first.
- None fit? Retry with fewer, plainer words (the kind of data, not the specific
  names), ask for more with `limit=20` (up to 50; page with `offset`), or read the
  whole catalog, one line per API: **https://mindcase.co/apis.md**.
- A task with two steps (find people, then their emails) is two APIs. Search for
  each step.

## 2. Read its inputs

```bash
curl https://api.mindcase.co/v1/data/linkedin/profiles
```

The same thing as readable markdown: `https://mindcase.co/api/linkedin/profiles.md`.

- `parameters`: what goes in `params`. `required: true` must be set. Enum values
  are in each parameter's `options` (lists over 25 are cut; add `?expand=options`
  for all).
- `input_modes`: many APIs take one of several inputs (by URL, or by search).
  Send the fields of one mode.
- `output_schema`: the columns you get back. **Each row is keyed by the column's
  `apiField`** (e.g. `businessName`), never by its display name.
- `sample_input`: an example `params`. Send **only keys listed in `parameters`**.
  Anything else is rejected with `422`.

**Ask before you run.** If the user's request doesn't give a value for a required
input (the search term, the location, the URLs, how many rows), ask for it. Don't
invent inputs. Most APIs take a row cap (`maxResults`, `maxItems`, `limit`...); set
it to control cost. Cost is about `rows x price_per_record`. Check
`GET /v1/balance` before large runs.

## 3. Run it

```bash
curl -X POST "https://api.mindcase.co/v1/data/linkedin/profiles/run?wait=true" \
  -H "Authorization: Bearer $MINDCASE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"params": {"queries": ["https://www.linkedin.com/in/williamhgates"]}}'
```

```json
{
  "job_id": "7f3a1c2e-...",
  "agent": "linkedin/profiles",
  "status": "completed",
  "row_count": 1,
  "returned": 1,
  "truncated": false,
  "data": [ { "firstName": "Bill", "lastName": "Gates", "followers": 35000000 } ]
}
```

`?wait=true` holds the request open up to 60s and returns the rows inline. Use it
by default.

- **Still running at 60s:** you get `{ job_id, status: "running" }`. Nothing is
  lost. Poll `GET /v1/jobs/{job_id}/results` every ~2s until `status` is final.
  For runs you expect to take minutes, skip `wait` and poll from the start.
- **More than 100 rows:** the response is `"truncated": true`. Get the rest from
  `GET /v1/jobs/{job_id}/results` or `GET /v1/jobs/{job_id}/download?format=csv`.
- **Status values:** `queued` → `running` → `completed` | `failed` | `cancelled` |
  `rejected_balance`. The last four are final; stop polling on any of them.
- **Running many jobs:** keep `wait=true` and run a bounded pool (20 to 50 in
  flight) rather than firing everything and polling each.

### Copy-paste helper

```python
import time, requests

API = "https://api.mindcase.co/v1"
HEADERS = {"Authorization": "Bearer mk_live_...", "Content-Type": "application/json"}

def run(api_id, params, poll=2.0, timeout=600):
    r = requests.post(f"{API}/data/{api_id}/run", params={"wait": "true"},
                      json={"params": params}, headers=HEADERS).json()
    if "job_id" not in r:
        raise RuntimeError(r.get("error") or r)
    if r.get("status") == "completed" and not r.get("truncated"):
        return r["data"]
    if r.get("status") in ("failed", "cancelled", "rejected_balance"):
        raise RuntimeError(r.get("error") or r["status"])
    deadline = time.time() + timeout
    while time.time() < deadline:
        r = requests.get(f"{API}/jobs/{r['job_id']}/results", headers=HEADERS).json()
        if r["status"] == "completed":
            return r["data"]
        if r["status"] in ("failed", "cancelled", "rejected_balance"):
            raise RuntimeError(r.get("error") or r["status"])
        time.sleep(poll)
    raise TimeoutError(r.get("job_id"))

rows = run("google-maps/places", {"keywords": "coffee", "location": "Austin, USA", "maxResults": 20})
```

### Retrying safely: `Idempotency-Key`

If a `POST .../run` times out you can't tell whether it started. Send an
`Idempotency-Key` header (a UUID per run) and the **same** key on the retry: within
24 hours it returns the original job instead of starting and charging a second run.
The same key with different params is a `422 idempotency_key_reused`.

## When something goes wrong

- Every HTTP error has the shape `{"error": {"code", "message", "request_id", "retryable", "details"}}`.
  Branch on `error.code`; show `error.message`.
- **Retry only when `retryable` is `true`**, after `Retry-After` (or
  `details.retry_after_seconds`). Otherwise back off exponentially with jitter, up
  to 30s, about 5 attempts.
- `401`: ask the user for a valid key. `402`: the wallet is empty; they top up at
  `details.top_up_url`. `422 invalid_params`: `details.errors` names each bad
  field; fix and resend. `429`: you hit a limit; wait for `Retry-After`.
- A run that starts and then fails comes back HTTP 200 with `status: "failed"`,
  an `error` sentence for the user, and `error_code` + `retryable`.
- A run that found nothing is a success: `completed`, `row_count: 0`, and a
  `notice` saying what to try next. It is not charged, except a flat search fee
  on some APIs. Every finished job states `charged` and `usd_charged`.
- Quote the `X-Request-ID` response header when you contact support.

Every error code, run outcome, rate limit and charging rule:
**https://mindcase.co/errors.md**.

## All endpoints

Paths are absolute on `https://api.mindcase.co`. Every route is also served under
the legacy `/api/v1/agents/...` prefix (`/v1/data/{group}/{slug}` =
`/api/v1/agents/{group}/{slug}`); the `/v1/...` form is current. An API id is
`group/slug`, and the slug can contain a slash (`google/maps/places`).

<!-- skills:endpoints:start: generated from /openapi.json by scripts/gen-skills-catalog.mjs; do not edit by hand -->
| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| GET | `/v1/balance` | yes | Get remaining USD balance. |
| GET | `/v1/data` | yes | List all agent groups. |
| GET | `/v1/data/{group}` | yes | List all agents in a group. |
| GET | `/v1/data/{group}/{slug}` | no | Get agent details + parameter schema. |
| POST | `/v1/data/{group}/{slug}/run` | yes | Start an agent job. |
| GET | `/v1/data/all` | no | List all agents across all groups, ordered by distinct-customer count, i.e. |
| GET | `/v1/data/search` | no | Find the right API for a task: keyword-ranked search over the whole catalog. |
| GET | `/v1/jobs` | yes | List the authenticated user's jobs from the last 7 days, newest first. |
| DELETE | `/v1/jobs/{job_id}` | yes | Stop a running job. |
| GET | `/v1/jobs/{job_id}` | yes | Get job status. |
| GET | `/v1/jobs/{job_id}/download` | yes | Stream a completed job's rows as a CSV, JSON or Excel (xlsx) file download. |
| GET | `/v1/jobs/{job_id}/results` | yes | Get job results (data). |
| GET | `/v1/usage/daily` | yes | Get daily API call counts and USD spend, plus spend per API, for the authenticated user. |

### Query parameters

| Endpoint | Param | Type | Default | Description |
|----------|-------|------|---------|-------------|
| `/v1/data/{group}/{slug}` | `expand` | string | none | Return the un-truncated payload: `options` for the full enum option lists, `sample` for the full sample rows, `full` for both. By default option list… |
| `/v1/data/{group}/{slug}/run` | `wait` | boolean | `false` | Opt-in synchronous mode: hold the request open until the run completes (or the wait times out) and return rows inline. Ignored for MCP-sourced runs. |
| `/v1/data/{group}/{slug}/run` | `wait_timeout` | number | none | Seconds to wait when wait=true (clamped to the server ceiling, default 60). On timeout you get {job_id, status:'running'} and poll /jobs/{id} + /jobs… |
| `/v1/data/search` | `limit` | integer | `5` | Results to return (max 50). |
| `/v1/data/search` | `offset` | integer | `0` | Skip this many results, to page past the first `limit`. |
| `/v1/data/search` | `q` (required) | string | none | What you need, in plain words. A short query (`linkedin company employees`) or the user's whole request pasted as-is both work. |
| `/v1/jobs` | `agent` | string | none | Only runs of this API, as `group/slug` (e.g. `zillow/properties`). |
| `/v1/jobs` | `created_after` | string | none | Only runs created at or after this ISO-8601 date/datetime (UTC if no offset). |
| `/v1/jobs` | `created_before` | string | none | Only runs created before this ISO-8601 date/datetime (UTC if no offset). |
| `/v1/jobs` | `cursor` | string | none | The `next_cursor` from the previous page. Omit for the newest runs. |
| `/v1/jobs` | `limit` | integer | `20` | Jobs per page, newest first (max 100). |
| `/v1/jobs` | `run_id` | string | none | Find a run by its ID: the full UUID, or its first 6+ characters. |
| `/v1/jobs` | `status` | string | none | Only return jobs in these states: one or a comma-separated list of `queued`, `running`, `completed`, `failed`, `cancelled`, `rejected_balance`. Omit… |
| `/v1/jobs/{job_id}/download` | `format` | string | `"csv"` | File format for the download: `csv`, `json` or `xlsx` (Excel). |
| `/v1/usage/daily` | `period` | string | `"30d"` | Window to report: `today` (since 00:00 UTC), `7d`, `30d`, `90d` or `all`. |
<!-- skills:endpoints:end -->

## Connect via MCP

If your client speaks the Model Context Protocol, add Mindcase as a remote MCP
server instead of calling REST. Same APIs, same prepaid wallet.

- **Server URL:** `https://mcp.mindcase.co/` (Streamable HTTP)
- **Auth:** OAuth (sign in with your Mindcase account; Claude.ai, ChatGPT and other
  clients with Client ID Metadata Documents need no setup), or send
  `Authorization: Bearer mk_live_...` on every request.

| Tool | What it does |
|------|--------------|
| `search_agents(query, limit, offset)` | Finds the right API for a task, best first. No auth. |
| `list_agents()` | The whole catalog. No auth. |
| `get_agent_schema(group, slug)` | The API's `parameters`, `input_modes` and a ready-to-run `example`. No auth. |
| `run_agent(group, slug, params)` | Checks `params` first (a bad call returns `ok: false` with the schema, nothing charged), runs, waits up to ~2 min, returns the first 100 rows plus `job_id`, `row_count` and `truncated`. |
| `fetch_results(job_id, offset, limit, fields)` | Pages through a finished job's rows, or picks up a job `run_agent` stopped waiting on. `fields` returns only the columns you name. |

Order: `search_agents` → `get_agent_schema` → `run_agent` → `fetch_results` if
`truncated` is true.

**Claude.ai:** Settings → Connectors → Add custom connector → `https://mcp.mindcase.co/`.

**Claude Code:**

```bash
claude mcp add --transport http mindcase https://mcp.mindcase.co/ \
  --header "Authorization: Bearer <MINDCASE_API_KEY>"
```

**Cursor and other clients that take a URL plus headers:**

```json
{
  "mcpServers": {
    "mindcase": {
      "url": "https://mcp.mindcase.co/",
      "headers": { "Authorization": "Bearer <MINDCASE_API_KEY>" }
    }
  }
}
```
