import { describe, expect, test } from "bun:test";
import { createRefreshQueue, request, type Transport } from "../workbench/src/client.ts";

const tick = () => new Promise((resolve) => setTimeout(resolve, 15));

describe("dashboard requests", () => {
  test("surfaces HTTP errors and invalid payloads instead of treating them as success", async () => {
    const fail: Transport = async () => Response.json({ error: "blocked by sensitive-content scan" }, { status: 400 });
    await expect(request("/announce", {}, fail)).rejects.toThrow("blocked by sensitive-content scan");
    const invalid: Transport = async () => new Response("<html>offline</html>", { status: 502 });
    await expect(request("/dashboard", {}, invalid)).rejects.toThrow("invalid response (502)");
  });

  test("encodes JSON writes and supports cancellation", async () => {
    const controller = new AbortController();
    const transport: Transport = async (url, options) => {
      expect(url).toBe("/api/v1/chat/send");
      expect(options?.method).toBe("POST");
      expect(options?.body).toBe('{"body":"hello"}');
      expect(options?.headers).toEqual({ "content-type": "application/json" });
      controller.abort();
      expect(options?.signal?.aborted).toBe(true);
      return Response.json({ ok: true });
    };
    expect(await request<{ ok: boolean }>("/chat/send", { method: "POST", body: { body: "hello" }, signal: controller.signal }, transport)).toEqual({ ok: true });
  });
});

describe("dashboard refresh queue", () => {
  test("coalesces a burst and never overlaps in-flight requests", async () => {
    let count = 0;
    let release: (() => void) | undefined;
    const queue = createRefreshQueue(async () => {
      count++;
      await new Promise<void>((resolve) => { release = resolve; });
    }, () => {}, 1);
    queue.schedule(true);
    for (let i = 0; i < 100; i++) queue.schedule();
    expect(count).toBe(1);
    release!();
    await tick();
    expect(count).toBe(2);
    release!();
    await tick();
    expect(count).toBe(2);
    queue.dispose();
  });

  test("recovers after errors and aborts/discards work on cleanup", async () => {
    const errors: unknown[] = [];
    let signal: AbortSignal | undefined;
    let count = 0;
    const queue = createRefreshQueue(async (nextSignal) => {
      signal = nextSignal;
      count++;
      if (count === 1) throw new Error("offline");
    }, (error) => errors.push(error), 1);
    queue.schedule(true);
    await tick();
    expect(errors).toHaveLength(1);
    queue.schedule(true);
    await tick();
    expect(count).toBe(2);
    queue.schedule();
    queue.dispose();
    expect(signal?.aborted).toBe(true);
    queue.schedule(true);
    await tick();
    expect(count).toBe(2);
  });
});
