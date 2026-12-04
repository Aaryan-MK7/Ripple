import { expect, test } from "bun:test";
import { buildApp } from "../src/http/app.ts";

const app = buildApp();

test("workbench and legacy bookmarks serve the same secured Ripple UI", async () => {
  const canonical = await app.request("http://localhost:7735/workbench");
  const legacy = await app.request("http://localhost:7735/dashboard");
  for (const response of [canonical, legacy]) {
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
  }
  const html = await canonical.text();
  expect(html).toContain("Ripple — Change-impact workbench");
  expect(await legacy.text()).toBe(html);
  expect(await (await app.request("http://localhost:7735/")).text()).toContain("/workbench");
});

test("local CLI requests and same-origin browser requests remain available", async () => {
  for (const address of ["localhost", "127.0.0.1", "[::1]"]) {
    const origin = `http://${address}:7735`;
    expect((await app.request(`${origin}/health`)).status).toBe(200);
    const response = await app.request(`${origin}/health`, { headers: { origin } });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect((await response.json() as { service: string }).service).toBe("ripple");
  }
});

test("the daemon rejects non-loopback hosts and DNS rebinding headers", async () => {
  expect((await app.request("http://attacker.example/health")).status).toBe(403);
  for (const host of ["attacker.example", "localhost.attacker.example", "user@localhost", "localhost/path", "127.0.0.1,attacker.example"]) {
    expect((await app.request("http://localhost/health", { headers: { host } })).status).toBe(403);
  }
});

test("cross-origin and opaque browser origins cannot read or mutate local state", async () => {
  for (const origin of ["https://attacker.example", "null", "http://localhost:9000"]) {
    expect((await app.request("http://localhost:7735/health", { headers: { origin } })).status).toBe(403);
    const response = await app.request("http://localhost:7735/api/v1/announce", {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ body: "untrusted broadcast" }),
    });
    expect(response.status).toBe(403);
  }
  expect((await app.request("http://localhost/health", { headers: { "sec-fetch-site": "cross-site" } })).status).toBe(403);
});

test("the live stream flushes readiness without waiting for a heartbeat", async () => {
  const controller = new AbortController();
  const response = await app.request("http://localhost:7735/events", { signal: controller.signal });
  const reader = response.body!.getReader();
  try {
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    expect(response.headers.get("cache-control")).toBe("no-store");
    const chunk = await reader.read();
    expect(new TextDecoder().decode(chunk.value)).toContain("event: ready");
  } finally {
    controller.abort();
    await reader.cancel();
  }
}, 2_000);
