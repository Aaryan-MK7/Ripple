import { Hono, type Context } from "hono";
import { streamSSE } from "hono/streaming";
import { buildApi } from "./api.ts";
import { bus } from "../core/events.ts";
import { registerMcpHttp } from "../mcp/http.ts";
import { localHttpGuard } from "../security/local-http.ts";
import pkg from "../../package.json" with { type: "json" };
// Single self-contained Ripple workbench (JS+CSS inlined by vite-plugin-singlefile).
// Static `text` import → bundled into the compiled binary AND read from the npm
// package on disk. The built file is committed so this import always resolves.
import workbenchHtmlRaw from "../../workbench/dist/index.html" with { type: "text" };
const workbenchHtml = workbenchHtmlRaw as unknown as string;

/**
 * Builds the daemon's HTTP surface: REST (/api/v1), live SSE (/events), the
 * Streamable HTTP MCP endpoint (/mcp), and the Ripple workbench (/workbench).
 */
export function buildApp(): Hono {
  const app = new Hono();
  app.use("*", localHttpGuard);

  app.get("/health", (c) =>
    c.json({ ok: true, service: "ripple", version: pkg.version, ts: new Date().toISOString() }),
  );
  app.get("/", (c) => c.text(`ripple v${pkg.version} — workbench at /workbench`));

  app.route("/api/v1", buildApi());

  // Live event stream for the workbench: every typed event pushed via the bus.
  app.get("/events", (c) =>
    streamSSE(c, async (stream) => {
      // Default (unnamed) message so the browser's EventSource.onmessage fires
      // for every event type; the type travels inside the payload.
      const unsub = bus.subscribe((event) => {
        void stream.writeSSE({ data: JSON.stringify(event) });
      });
      // Direct messages travel on a named "chat" channel (avoids colliding with
      // the default "message" event name) so the workbench can render chat live.
      const unsubMsg = bus.onMessage((msg) => {
        void stream.writeSSE({ event: "chat", data: JSON.stringify(msg) });
      });
      const stop = () => {
        unsub();
        unsubMsg();
      };
      stream.onAbort(stop);
      try {
        // Flush headers immediately rather than leaving EventSource connecting
        // until the first event or the 25-second heartbeat.
        await stream.writeSSE({ event: "ready", data: "{}" });
        while (!stream.closed && !stream.aborted) {
          await stream.sleep(25_000);
          await stream.writeSSE({ event: "heartbeat", data: "{}" });
        }
      } finally {
        stop();
      }
    }),
  );

  // Streamable HTTP MCP endpoint for local clients.
  registerMcpHttp(app);

  const renderWorkbench = (c: Context) =>
    workbenchHtml ? c.html(workbenchHtml) : c.text("ripple: workbench unavailable", 503);
  app.get("/workbench", renderWorkbench);
  app.get("/dashboard", renderWorkbench); // Existing bookmarks remain valid.

  return app;
}
