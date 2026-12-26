import { viewerHeaders, sessionChanged } from "./session";
export async function api(body: object, signal?: AbortSignal) {
  const res = await fetch("/api", {
    method: "POST",
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(15000)])
      : AbortSignal.timeout(15000),
    headers: { "Content-Type": "application/json", ...viewerHeaders() },
    body: JSON.stringify(body),
  });
  if (res.status === 412) sessionChanged();
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Please try again.");
  return data;
}
