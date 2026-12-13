import { api } from "../daemon/client.ts";
import { createToolCtx } from "./tool-ctx.ts";

// Only the persistent stdio bridge reports a connection PID; short-lived CLI
// commands must not replace the agent's liveness token.
export const restCtx = createToolCtx(api, process.pid);
