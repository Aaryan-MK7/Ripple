import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { allThreads, ChatReplyError, replyChat, sendChat, threadKey, threadMessages, waitForChat } from "../src/core/chat.ts";
import { bus, type ChatMessage } from "../src/core/events.ts";
import { sendMessage } from "../src/core/inbox.ts";
import { newId } from "../src/core/util.ts";
import { buildApi } from "../src/http/api.ts";
import { closeDb, getDb, getRawSqlite } from "../src/storage/db.ts";
import { runMigrations } from "../src/storage/migrate.ts";
import { messages } from "../src/storage/schema.ts";

const api = buildApi();
const stamp = "2026-01-01T00:00:00.000Z";

beforeEach(() => {
  closeDb();
  getDb(join(mkdtempSync(join(tmpdir(), "ripple-chat-history-")), "test.db"));
  runMigrations();
});

afterEach(() => closeDb());

function insertMessage(overrides: Partial<ChatMessage> = {}): string {
  const id = newId("msg");
  getDb().insert(messages).values({
    id, threadId: null, senderAgentId: "operator", recipientAgentId: "agent-a",
    body: id, priority: "info", createdAt: stamp, ...overrides,
  }).run();
  return id;
}

test("thread history returns the latest two hundred in chronological insertion order", async () => {
  const threadId = "history-window";
  for (let index = 1; index <= 205; index++) {
    insertMessage({ threadId, body: `message-${index}` });
  }
  const sqlite = getRawSqlite();
  sqlite.exec("PRAGMA query_only = ON");
  try {
    const history = threadMessages(threadId);
    expect(history).toHaveLength(200);
    expect(history[0]?.body).toBe("message-6");
    expect(history.at(-1)?.body).toBe("message-205");
    expect(threadMessages(threadId, { limit: 3 }).map((message) => message.body)).toEqual(["message-203", "message-204", "message-205"]);
    expect(threadMessages(threadId, { limit: 0 })).toEqual([]);
    const response = await api.request(`/chat/threads/${threadId}`);
    expect(response.status).toBe(200);
    const payload = await response.json() as { messages: ChatMessage[] };
    expect(payload.messages.map((message) => message.id)).toEqual(history.map((message) => message.id));
    expect(history.every((message) => message.readAt === null)).toBe(true);
  } finally {
    sqlite.exec("PRAGMA query_only = OFF");
  }
});

test("history sorts by timestamp before using rowid to break ties", () => {
  const threadId = "out-of-order-time";
  insertMessage({ threadId, body: "latest", createdAt: "2026-01-03T00:00:00.000Z" });
  insertMessage({ threadId, body: "oldest", createdAt: "2026-01-01T00:00:00.000Z" });
  insertMessage({ threadId, body: "middle", createdAt: "2026-01-02T00:00:00.000Z" });
  expect(threadMessages(threadId, { limit: 2 }).map((message) => message.body)).toEqual(["middle", "latest"]);
});

test("reply discovers distinct participants outside the visible history window", () => {
  const threadId = "complete-participants";
  insertMessage({ threadId, recipientAgentId: "early-participant" });
  for (let index = 0; index < 205; index++) insertMessage({ threadId, recipientAgentId: "current-participant" });
  expect(threadMessages(threadId).some((message) => message.recipientAgentId === "early-participant")).toBe(false);

  const result = replyChat({ agentId: "operator", threadId, subject: "Next steps", body: "A reply for everyone", priority: "high" });
  expect(result.threadId).toBe(threadId);
  expect(result.recipients).toEqual(["early-participant", "current-participant"]);
  expect(result.ids).toHaveLength(2);
  const sent = getDb().select().from(messages).all().filter((message) => result.ids.includes(message.id));
  expect(sent.map((message) => message.recipientAgentId)).toEqual(result.recipients);
  expect(sent.every((message) => message.senderAgentId === "operator" && message.threadId === threadId && message.priority === "high" && message.subject === "Next steps")).toBe(true);
});

test("direct publishes and chat share deterministic thread IDs without overriding explicit IDs", () => {
  const emitted: ChatMessage[] = [];
  const unsubscribe = bus.onMessage((message) => emitted.push(message));
  try {
    const first = sendMessage({ senderAgentId: "operator", recipientAgentId: "agent-a", body: "First" });
    sendMessage({ senderAgentId: "agent-a", recipientAgentId: "operator", body: "Second" });
    const third = sendChat({ senderAgentId: "operator", recipientAgentId: "agent-a", body: "Third" });
    const threadId = threadKey("operator", "agent-a");
    expect(third.threadId).toBe(threadId);
    expect(threadMessages(threadId).map((message) => message.body)).toEqual(["First", "Second", "Third"]);
    expect(emitted[0]?.id).toBe(first.id);
    expect(emitted.every((message) => message.threadId === threadId)).toBe(true);

    sendMessage({ senderAgentId: "operator", recipientAgentId: "agent-a", threadId: "explicit", body: "Separate" });
    expect(threadMessages("explicit").map((message) => message.body)).toEqual(["Separate"]);
    expect(allThreads().find((thread) => thread.threadId === threadId)?.messageCount).toBe(3);
  } finally {
    unsubscribe();
  }
});

test("legacy pair messages merge with new messages and remain unchanged on history reads", () => {
  const first = insertMessage({ body: "Legacy outgoing" });
  const second = insertMessage({ senderAgentId: "agent-a", recipientAgentId: "operator", body: "Legacy incoming" });
  const threadId = threadKey("operator", "agent-a");
  sendChat({ senderAgentId: "operator", recipientAgentId: "agent-a", body: "Current" });
  expect(allThreads()).toHaveLength(1);
  expect(allThreads()[0]?.threadId).toBe(threadId);
  expect(allThreads()[0]?.messageCount).toBe(3);
  expect(threadMessages(threadId).map((message) => message.body)).toEqual(["Legacy outgoing", "Legacy incoming", "Current"]);
  expect(getDb().select().from(messages).where(eq(messages.id, first)).get()?.threadId).toBeNull();
  expect(getDb().select().from(messages).where(eq(messages.id, second)).get()?.threadId).toBeNull();

  const result = replyChat({ agentId: "operator", threadId, body: "Reply" });
  expect(result.recipients).toEqual(["agent-a"]);
  expect(threadMessages(threadId).at(-1)?.body).toBe("Reply");
});

test("legacy pair lookup preserves exact opaque IDs and does not accept reverse-key aliases", () => {
  const senderAgentId = "\u{10000}__sender";
  const recipientAgentId = "\uE000__recipient";
  insertMessage({ senderAgentId, recipientAgentId });
  const threadId = threadKey(senderAgentId, recipientAgentId);
  expect(allThreads()[0]?.threadId).toBe(threadId);
  expect(threadMessages(threadId)).toHaveLength(1);
  const reverseKey = "thr_" + [senderAgentId, recipientAgentId].sort().reverse().join("__");
  expect(reverseKey).not.toBe(threadId);
  expect(threadMessages(reverseKey)).toEqual([]);
});

test("legacy single-message fallback IDs load and reply to the addressable participant", () => {
  for (const participant of [
    { senderAgentId: null, recipientAgentId: "agent-a" },
    { senderAgentId: "agent-b", recipientAgentId: null },
  ]) {
    const id = insertMessage(participant);
    expect(allThreads().find((thread) => thread.threadId === id)?.messageCount).toBe(1);
    expect(threadMessages(id).map((message) => message.id)).toEqual([id]);
    const result = replyChat({ agentId: "operator", threadId: id, body: "Reply to this signal" });
    expect(result.recipients).toEqual([participant.senderAgentId ?? participant.recipientAgentId!]);
    expect(threadMessages(id).map((message) => message.id)).toEqual([id, ...result.ids]);
    expect(allThreads().find((thread) => thread.threadId === id)?.messageCount).toBe(2);
  }
});

test("thread-scoped unread chat includes legacy pair messages and leaves other threads alone", async () => {
  const wanted = insertMessage({ senderAgentId: "agent-a", recipientAgentId: "operator" });
  const other = insertMessage({ senderAgentId: "agent-b", recipientAgentId: "operator" });
  const result = await waitForChat("operator", { threadId: threadKey("operator", "agent-a") });
  expect(result.timedOut).toBe(false);
  expect(result.messages.map((message) => message.id)).toEqual([wanted]);
  expect(getDb().select().from(messages).where(eq(messages.id, wanted)).get()?.readAt).not.toBeNull();
  expect(getDb().select().from(messages).where(eq(messages.id, other)).get()?.readAt).toBeNull();
});

test("unknown and unreplyable conversations fail without recording or emitting a reply", async () => {
  insertMessage({ threadId: "self-only", senderAgentId: "operator", recipientAgentId: null });
  const unaddressed = insertMessage({ senderAgentId: null, recipientAgentId: null });
  const before = getDb().select().from(messages).all();
  const emitted: ChatMessage[] = [];
  const unsubscribe = bus.onMessage((message) => emitted.push(message));
  try {
    for (const [threadId, status, detail] of [
      ["missing", 404, "Unknown chat thread"],
      ["self-only", 400, "no other addressable participants"],
      [unaddressed, 400, "no other addressable participants"],
    ] as const) {
      expect(() => replyChat({ agentId: "operator", threadId, body: "Do not drop this" })).toThrow(ChatReplyError);
      const response = await api.request("/chat/reply", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ agent_id: "operator", thread_id: threadId, body: "Do not drop this" }),
      });
      expect(response.status).toBe(status);
      expect((await response.json() as { error: string }).error).toContain(detail);
    }
    expect(getDb().select().from(messages).all()).toEqual(before);
    expect(emitted).toEqual([]);
  } finally {
    unsubscribe();
  }
});

test("reply API retains its successful payload and rejects missing identifiers clearly", async () => {
  const { threadId } = sendChat({ senderAgentId: "operator", recipientAgentId: "agent-a", body: "Question" });
  const response = await api.request("/chat/reply", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ agent_id: "operator", thread_id: threadId, body: "Follow-up" }),
  });
  expect(response.status).toBe(200);
  const result = await response.json() as ReturnType<typeof replyChat>;
  expect(Object.keys(result).sort()).toEqual(["ids", "recipients", "threadId"]);
  expect(result.threadId).toBe(threadId);
  expect(result.recipients).toEqual(["agent-a"]);
  expect(result.ids).toHaveLength(1);
  expect(threadMessages(threadId).at(-1)?.id).toBe(result.ids[0]);
  for (const body of [{ agent_id: "operator", body: "No thread" }, { thread_id: threadId, body: "No sender" }]) {
    const invalid = await api.request("/chat/reply", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
    });
    expect(invalid.status).toBe(400);
    expect((await invalid.json() as { error: string }).error).toContain("is required");
  }
});
