import { expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { buildApp } from "../src/http/app.ts";

const app = buildApp();
// Deliberately synthetic scanner fixture, never a real credential.
const fixture = "ghp_" + "x".repeat(36);

test("announcement bodies and all message subjects use the outbound scanner", async () => {
  const requests = [
    ["/announce", { body: fixture }],
    ["/announce", { subject: fixture, body: "normal message" }],
    ["/chat/send", { subject: fixture, body: "normal message" }],
    ["/chat/reply", { subject: fixture, body: "normal message" }],
    ["/publish", { kind: "message", subject: fixture, body: "normal message" }],
  ] as const;
  for (const [path, body] of requests) {
    const response = await app.request(`/api/v1${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    expect(response.status).toBe(400);
    const result = await response.text();
    expect(result).toContain("blocked by sensitive-content scan");
    expect(result).not.toContain(fixture);
  }
});

test("deny-list findings never echo the matching content", () => {
  const home = mkdtempSync(join(tmpdir(), "ripple-deny-"));
  const marker = "private-example-marker";
  writeFileSync(join(home, "deny.txt"), marker + "\n");
  const result = Bun.spawnSync([process.execPath, "--eval", `
    import { scanSecrets } from "./src/security/scan.ts";
    console.log(JSON.stringify(scanSecrets("private-example-marker")));
  `], {
    cwd: join(import.meta.dir, ".."),
    env: { ...process.env, RIPPLE_HOME: home },
  });
  expect(result.exitCode).toBe(0);
  expect(JSON.parse(result.stdout.toString())).toEqual([{ kind: "denied-content", severity: "high" }]);
  expect(result.stdout.toString()).not.toContain(marker);
});
