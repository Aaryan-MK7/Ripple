import { expect, test } from "bun:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const command = process.env.RIPPLE_TEST_BINARY
  ? [resolve(root, process.env.RIPPLE_TEST_BINARY)]
  : [process.execPath, join(root, "src/index.ts")];

async function fixture() {
  const home = mkdtempSync(join(tmpdir(), "ripple-runtime-"));
  const repo = join(home, "repo");
  const other = join(home, "other");
  for (const path of [repo, other]) {
    expect(Bun.spawnSync(["git", "init", "--initial-branch=main", path]).exitCode).toBe(0);
  }
  mkdirSync(join(repo, "http"));
  mkdirSync(join(repo, "stdio"));
  writeFileSync(join(home, "config.json"), JSON.stringify({ workers: { autoEnroll: false, enrolled: [] } }));
  writeFileSync(join(home, "deny.txt"), "synthetic-e2e-denied-content\n");
  const env = Object.fromEntries(Object.entries({
    ...process.env, RIPPLE_HOME: home, RIPPLE_PORT: "0", RIPPLE_MEMORY: "keyword", RIPPLE_SCAN: "block", NO_COLOR: "1",
  }).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
  delete env.RIPPLE_OWNER_TOKEN;
  let daemon: ReturnType<typeof Bun.spawn> | undefined;
  let url = "";
  const cli = (...args: string[]) => Bun.spawnSync([...command, ...args], { cwd: repo, env, timeout: 12_000 });
  const start = async () => {
    daemon = Bun.spawn([...command, "daemon"], { cwd: repo, env, stdout: "ignore", stderr: "pipe" });
    const deadline = Date.now() + 10_000;
    while (Date.now() < deadline) {
      if (daemon.exitCode !== null) {
        const stderr = daemon.stderr;
        throw new Error(`daemon exited: ${typeof stderr === "object" ? await new Response(stderr).text() : daemon.exitCode}`);
      }
      if (existsSync(join(home, "daemon.lock"))) {
        const lock = JSON.parse(readFileSync(join(home, "daemon.lock"), "utf8"));
        url = `http://127.0.0.1:${lock.port}`;
        try {
          if ((await fetch(`${url}/health`, { signal: AbortSignal.timeout(500) })).ok) return;
        } catch { /* wait for the listener */ }
      }
      await Bun.sleep(25);
    }
    throw new Error("isolated daemon did not start");
  };
  const stop = async () => {
    const result = cli("stop");
    expect(result.stdout.toString()).toContain("daemon stopped");
    expect(result.exitCode).toBe(0);
    await daemon?.exited;
    expect(existsSync(join(home, "daemon.lock"))).toBe(false);
  };
  const cleanup = async () => {
    if (daemon && daemon.exitCode === null) {
      daemon.kill("SIGKILL");
      await daemon.exited;
    }
  };
  try {
    await start();
  } catch (error) {
    await cleanup();
    throw error;
  }
  return { home, repo, other, env, cli, start, stop, cleanup, url: () => url };
}

async function connect(f: Awaited<ReturnType<typeof fixture>>, transport: "http" | "stdio") {
  const client = new Client({ name: "ripple-runtime-test", version: "1.0.0" });
  await client.connect(transport === "http"
    ? new StreamableHTTPClientTransport(new URL(`${f.url()}/mcp`))
    : new StdioClientTransport({ command: command[0]!, args: [...command.slice(1), "mcp"], cwd: f.repo, env: f.env, stderr: "pipe" }));
  return client;
}

async function tool(client: Client, name: string, args: Record<string, unknown>) {
  const result = await client.callTool({ name, arguments: args });
  expect(result.isError).not.toBe(true);
  const content = result.content as { type: string; text: string }[];
  return JSON.parse(content.find((item) => item.type === "text")!.text);
}

test("CLI, REST and both MCP transports share state that survives a daemon restart", async () => {
  const f = await fixture();
  let http: Client | undefined;
  let stdio: Client | undefined;
  try {
    expect(f.cli("init").exitCode).toBe(0);
    const map = join(f.home, "services.yaml");
    writeFileSync(map, "services:\n  billing: {}\n  checkout:\n    consumes: [{service: billing}]\n  storefront:\n    consumes: [{service: checkout}]\n  acceptance:\n    owns_integration_tests_for: [billing, checkout]\n");
    expect(f.cli("service", "scan", map).exitCode).toBe(0);
    const impact = await (await fetch(`${f.url()}/api/v1/impact?service=billing`)).json() as { summary: unknown };
    expect(impact.summary).toEqual({ direct: 1, indirect: 1, testOwners: 1, affectedAgents: 0 });
    http = await connect(f, "http");
    stdio = await connect(f, "stdio");
    expect((await http.listTools()).tools).toHaveLength(8);
    expect((await stdio.listTools()).tools).toHaveLength(8);
    const a = await tool(http, "register", { name: "runtime-http", repo_path: f.repo, worktree_path: join(f.repo, "http"), role: "worker" });
    const b = await tool(stdio, "register", { name: "runtime-stdio", repo_path: f.repo, worktree_path: join(f.repo, "stdio"), role: "worker" });
    await tool(stdio, "register", { name: "runtime-other", repo_path: f.other, role: "worker" });
    for (const client of [http, stdio]) {
      const found = await tool(client, "discover", { repo_id: a.agent.repoId });
      expect(found.agents.map((agent: { id: string }) => agent.id).sort()).toEqual([a.agent_id, b.agent_id].sort());
    }
    const task = await tool(stdio, "task", { agent_id: b.agent_id, action: "claim", title: "Inspect the billing change" });
    await tool(http, "task", { agent_id: b.agent_id, action: "update", task_id: task.task.id, status: "in_progress" });
    const chat = await tool(stdio, "chat", { agent_id: b.agent_id, action: "send", to: a.agent_id, body: "Please inspect billing." });
    await tool(http, "chat", { agent_id: a.agent_id, action: "reply", thread_id: chat.threadId, body: "I will inspect the contract." });
    const history = await tool(stdio, "chat", { agent_id: b.agent_id, action: "history", thread_id: chat.threadId });
    expect(history.messages.map((message: { body: string }) => message.body)).toEqual(["Please inspect billing.", "I will inspect the contract."]);
    await tool(http, "publish", { producer_agent_id: a.agent_id, type: "test_failure_reported", summary: "Runtime fixture signal" });
    await tool(stdio, "sync", { agent_id: b.agent_id });
    await tool(http, "decision", { title: "Retain the billing contract", created_by: "runtime-test" });
    await tool(stdio, "memory", { action: "remember", body: "billingkeyword remains backward compatible", repo_id: a.agent.repoId });
    const memories = await tool(http, "memory", { action: "recall", query: "billingkeyword", repo_id: a.agent.repoId });
    expect(memories.memories).toHaveLength(1);
    expect((await (await fetch(`${f.url()}/api/v1/workers`)).json() as { workers: unknown[] }).workers).toEqual([]);
    await http.close();
    http = undefined;
    await stdio.close();
    stdio = undefined;
    await f.stop();
    await f.start();
    const snapshot = await (await fetch(`${f.url()}/api/v1/dashboard`)).json() as { tasks: { id: string; status: string }[]; decisions: unknown[] };
    expect(snapshot.tasks.find((entry) => entry.id === task.task.id)?.status).toBe("in_progress");
    expect(snapshot.decisions).toHaveLength(1);
    expect(f.cli("memory", "recall", "billingkeyword").stdout.toString()).toContain("backward compatible");
    expect((await fetch(`${f.url()}/api/v1/impact?service=billing`)).status).toBe(200);
    expect((await fetch(`${f.url()}/workbench`)).status).toBe(200);
    expect((await fetch(`${f.url()}/dashboard`)).status).toBe(200);
    expect((await fetch(`${f.url()}/health`, { headers: { origin: "https://invalid.example" } })).status).toBe(403);
    await f.stop();
  } finally {
    await http?.close();
    await stdio?.close();
    await f.cleanup();
  }
}, 30_000);

for (const transport of ["http", "stdio"] as const) {
  test(`${transport} MCP reports rejected outbound content as an error without persisting it`, async () => {
    const f = await fixture();
    let client: Client | undefined;
    try {
      client = await connect(f, transport);
      const agent = await tool(client, "register", { name: "scanner-test", repo_path: f.repo, role: "worker" });
      for (const [name, args] of [
        ["chat", { agent_id: agent.agent_id, action: "send", to: "operator", subject: "synthetic-e2e-denied-content", body: "ordinary body" }],
        ["publish", { producer_agent_id: agent.agent_id, kind: "message", recipient_agent_id: "operator", body: "synthetic-e2e-denied-content" }],
      ] as const) {
        const result = await client.callTool({ name, arguments: args });
        expect(result.isError).toBe(true);
        expect(JSON.stringify(result.content)).toContain("blocked by sensitive-content scan");
        expect(JSON.stringify(result.content)).not.toContain("synthetic-e2e-denied-content");
      }
      const threads = await (await fetch(`${f.url()}/api/v1/chat/threads`)).json() as { threads: unknown[] };
      expect(threads.threads).toEqual([]);
      await client.close();
      client = undefined;
      await f.stop();
    } finally {
      await client?.close();
      await f.cleanup();
    }
  }, 20_000);
}

test("stop closes an open browser event stream and releases the daemon lock", async () => {
  const f = await fixture();
  const abort = new AbortController();
  let cancel: (() => Promise<void>) | undefined;
  try {
    const response = await fetch(`${f.url()}/events`, { signal: abort.signal });
    const reader = response.body!.getReader();
    cancel = () => reader.cancel();
    expect(new TextDecoder().decode((await reader.read()).value)).toContain("event: ready");
    await f.stop();
  } finally {
    abort.abort();
    await cancel?.().catch(() => {});
    await f.cleanup();
  }
}, 15_000);

test("a CLI command auto-starts its own daemon from an unrelated directory", async () => {
  const f = await fixture();
  try {
    await f.stop();
    const result = f.cli("init");
    expect(result.stderr.toString()).toBe("");
    expect(result.exitCode).toBe(0);
    expect(result.stdout.toString()).toContain("registered repo");
    expect(existsSync(join(f.home, "daemon.lock"))).toBe(true);
    await f.stop();
  } finally {
    f.cli("stop");
    await f.cleanup();
  }
}, 20_000);
