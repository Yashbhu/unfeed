// Some in-app browsers implement AbortController without AbortSignal.any.
// Keep navigation cancellation and a deadline on those readers too.
export async function boundedRequest(
  url: string,
  init: RequestInit,
  ms: number,
) {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  const signal = init.signal;
  if (signal?.aborted) cancel();
  else signal?.addEventListener("abort", cancel, { once: true });
  const timer = setTimeout(cancel, ms);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    if (response.status === 412)
      return {
        status: response.status,
        ok: false,
        data: { error: "Your session changed." },
      };
    return {
      status: response.status,
      ok: response.ok,
      data: await response.json(),
    };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}
