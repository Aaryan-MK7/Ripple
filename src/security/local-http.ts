import type { MiddlewareHandler } from "hono";

function isLoopback(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";
}

function isLocalAuthority(authority: string): boolean {
  try {
    const parsed = new URL(`http://${authority}`);
    return parsed.host === authority.toLowerCase() && isLoopback(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * The daemon is a local single-user API, not a network service. A loopback bind
 * alone does not stop browser requests or DNS rebinding to a developer's machine.
 * Non-browser CLI/MCP clients omit Origin and remain supported.
 */
export const localHttpGuard: MiddlewareHandler = async (c, next) => {
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "no-referrer");
  c.header("Content-Security-Policy", "frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'");
  c.header("Cache-Control", "no-store");
  const url = new URL(c.req.url);
  const host = c.req.header("host");
  if (!isLoopback(url.hostname) || (host !== undefined && !isLocalAuthority(host))) {
    return c.json({ error: "Ripple only accepts loopback hosts" }, 403);
  }

  const origin = c.req.header("origin");
  if ((origin !== undefined && origin !== url.origin) || c.req.header("sec-fetch-site") === "cross-site") {
    return c.json({ error: "Cross-origin access to Ripple is not allowed" }, 403);
  }

  await next();
  // Streaming helpers set their own cache defaults while constructing the
  // response. Reassert the local-state policy before returning it to Bun.
  c.header("Cache-Control", "no-store");
};
