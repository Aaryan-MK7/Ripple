import { expect, test } from "bun:test";
import { createToolCtx } from "../src/mcp/tool-ctx.ts";

test("MCP discovery maps repository filters and encodes their values", async () => {
  let path = "";
  const ctx = createToolCtx(async (_method, url) => {
    path = url;
    return { ok: true, status: 200, data: { agents: [] } };
  });
  await ctx.discover({ repo_id: "repo with & signs", capability: "C++", status: undefined });
  const query = new URL(path, "http://localhost").searchParams;
  expect(query.get("repoId")).toBe("repo with & signs");
  expect(query.get("capability")).toBe("C++");
  expect(query.has("repo_id")).toBe(false);
  expect(query.has("status")).toBe(false);
});

test("only persistent stdio bridges stamp a connection PID", async () => {
  const bodies: unknown[] = [];
  const request = async (_method: string, _path: string, body?: unknown) => {
    bodies.push(body);
    return { ok: true, status: 200, data: {} };
  };
  await createToolCtx(request).register({ name: "http" });
  await createToolCtx(request, 123).register({ name: "stdio", connection_pid: 456 });
  expect(bodies).toEqual([{ name: "http" }, { name: "stdio", connection_pid: 123 }]);
});

test("MCP message severity maps to REST message priority", async () => {
  let body: unknown;
  const ctx = createToolCtx(async (_method, _path, value) => {
    body = value;
    return { ok: true, status: 200, data: {} };
  });
  await ctx.publish({ kind: "message", severity: "high", body: "needs review" });
  expect(body).toEqual({ kind: "message", severity: "high", priority: "high", body: "needs review" });
});

test("MCP wait retries a transport interruption once, not an HTTP rejection", async () => {
  let calls = 0;
  const interrupted = createToolCtx(async () => {
    if (++calls === 1) throw new Error("connection lost");
    return { ok: true, status: 200, data: { messages: [] } };
  });
  expect(await interrupted.chat({ action: "wait", agent_id: "test" })).toEqual({ messages: [] });
  expect(calls).toBe(2);
  calls = 0;
  const rejected = createToolCtx(async () => {
    calls++;
    return { ok: false, status: 400, data: { error: "request rejected" } };
  });
  await expect(rejected.chat({ action: "wait", agent_id: "test" })).rejects.toThrow("request rejected");
  expect(calls).toBe(1);
});

test("MCP writes are never replayed and non-JSON errors still report HTTP failure", async () => {
  let calls = 0;
  const interrupted = createToolCtx(async () => {
    calls++;
    throw new Error("connection lost after write");
  });
  await expect(interrupted.chat({ action: "send", body: "ordinary message" })).rejects.toThrow("connection lost after write");
  expect(calls).toBe(1);
  const rejected = createToolCtx(async () => ({ ok: false, status: 500, data: {} }));
  await expect(rejected.task({ action: "claim" })).rejects.toThrow("HTTP 500");
});
