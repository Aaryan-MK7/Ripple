export type Transport = (path: string, options?: RequestInit) => Promise<Response>;

export async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; signal?: AbortSignal } = {},
  transport: Transport = fetch,
): Promise<T> {
  const deadline = AbortSignal.timeout(12_000);
  const response = await transport(`/api/v1${path}`, {
    method: options.method ?? "GET",
    headers: options.body === undefined ? {} : { "content-type": "application/json" },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: options.signal ? AbortSignal.any([options.signal, deadline]) : deadline,
  });
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error(`The daemon returned an invalid response (${response.status}).`);
  }
  if (!response.ok) {
    const detail = payload && typeof payload === "object" && "error" in payload ? payload.error : null;
    throw new Error(typeof detail === "string" ? detail : `Request failed (${response.status}).`);
  }
  return payload as T;
}

/** One request at a time; event bursts during a request trigger one trailing refresh. */
export function createRefreshQueue(
  run: (signal: AbortSignal) => Promise<void>,
  onError: (error: unknown) => void,
  delay = 250,
) {
  let disposed = false;
  let running = false;
  let dirty = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let controller: AbortController | undefined;

  async function flush() {
    timer = undefined;
    if (disposed || running) return;
    running = true;
    dirty = false;
    controller = new AbortController();
    try {
      await run(controller.signal);
    } catch (error) {
      if (!disposed) onError(error);
    } finally {
      running = false;
      if (!disposed && dirty) schedule();
    }
  }

  function schedule(immediate = false) {
    if (disposed) return;
    dirty = true;
    if (running) return;
    if (timer !== undefined) {
      if (!immediate) return;
      clearTimeout(timer);
    }
    if (immediate) void flush();
    else timer = setTimeout(() => void flush(), delay);
  }

  return {
    schedule,
    dispose() {
      disposed = true;
      if (timer !== undefined) clearTimeout(timer);
      controller?.abort();
    },
  };
}
