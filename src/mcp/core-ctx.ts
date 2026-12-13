import { buildApi } from "../http/api.ts";
import { createToolCtx } from "./tool-ctx.ts";

// In-process requests reuse REST validation without another network hop.
// The outer HTTP app still enforces the local-origin trust boundary.
const api = buildApi();
export const coreCtx = createToolCtx(async (method, path, body) => {
  const response = await api.request(path.replace(/^\/api\/v1/, ""), {
    method,
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { ok: response.ok, status: response.status, data: await response.json() };
});
