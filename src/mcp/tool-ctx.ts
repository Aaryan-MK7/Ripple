import type { ApiResult } from "../daemon/client.ts";
import type { ToolCtx } from "./tools.ts";

type Request = (method: string, path: string, body?: unknown) => Promise<ApiResult>;

/** One mapping for both MCP transports, including REST validation and errors. */
export function createToolCtx(request: Request, connectionPid?: number): ToolCtx {
  const withPid = (args: Record<string, unknown>) =>
    connectionPid ? { ...args, connection_pid: connectionPid } : args;
  const unwrap = (response: ApiResult) => {
    if (!response.ok) {
      const error = (response.data as { error?: unknown } | null)?.error;
      throw new Error(typeof error === "string" ? error : `Ripple request failed (HTTP ${response.status})`);
    }
    return response.data;
  };
  const data = (method: string, path: string, body?: unknown) => request(method, path, body).then(unwrap);
  return {
    register: (a) => data("POST", "/api/v1/register", withPid(a)),
    sync: (a) => data("POST", `/api/v1/agents/${encodeURIComponent(a.agent_id)}/sync`, withPid({ ack: true })),
    publish: (a) => data("POST", "/api/v1/publish", withPid(
      a.kind === "message" ? { ...a, priority: a.severity } : a,
    )),
    task: (a) => data("POST", "/api/v1/tasks", withPid(a)),
    decision: (a) => data("POST", "/api/v1/decisions", a),
    discover: (a) => {
      const query = new URLSearchParams();
      for (const [key, value] of Object.entries(a)) {
        if (value != null) query.set(key === "repo_id" ? "repoId" : key, String(value));
      }
      return data("GET", `/api/v1/agents${query.size ? `?${query}` : ""}`);
    },
    chat: (a) => {
      switch (a.action) {
        case "reply":
          return data("POST", "/api/v1/chat/reply", withPid(a));
        case "wait":
          // Retry transport interruption only. Rejected requests must stay errors,
          // and writes are never automatically replayed.
          return request("POST", "/api/v1/chat/wait", withPid(a))
            .catch(() => request("POST", "/api/v1/chat/wait", withPid(a)))
            .then(unwrap);
        case "threads":
          return data("GET", `/api/v1/chat/threads?agentId=${encodeURIComponent(String(a.agent_id))}`);
        case "history":
          return data("GET", `/api/v1/chat/threads/${encodeURIComponent(String(a.thread_id))}`);
        default:
          return data("POST", "/api/v1/chat/send", withPid(a));
      }
    },
    memory: (a) => data("POST", "/api/v1/memory", withPid(a)),
  };
}
