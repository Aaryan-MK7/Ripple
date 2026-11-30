import { expect, test } from "bun:test";
import { mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function runCli(args: string[], home: string) {
  const env: NodeJS.ProcessEnv = { ...process.env, RIPPLE_HOME: home };
  delete env.RIPPLE_OWNER_TOKEN;
  return Bun.spawnSync([process.execPath, "run", "src/index.ts", ...args], {
    cwd: join(import.meta.dir, ".."),
    env,
  });
}

test("the executable identifies itself as Ripple", () => {
  const result = runCli(["--help"], mkdtempSync(join(tmpdir(), "ripple-help-")));
  expect(result.exitCode).toBe(0);
  expect(result.stdout.toString()).toContain("Usage: ripple <command>");
  expect(result.stdout.toString()).not.toContain("nerveplane");
});

test("owner initialization creates a private file without printing credentials", () => {
  const home = mkdtempSync(join(tmpdir(), "ripple-owner-"));
  const result = runCli(["owner", "init"], home);
  expect(result.exitCode).toBe(0);
  const output = result.stdout.toString();
  expect(output).toContain("owner secret created");
  expect(output).not.toContain("token:");
  expect(output).not.toMatch(/[A-Za-z0-9_-]{32}/);
  expect(statSync(join(home, "owner.token")).mode & 0o777).toBe(0o600);
  const again = runCli(["owner", "init"], home);
  expect(again.exitCode).toBe(0);
  expect(again.stdout.toString()).toContain("already configured");
  expect(again.stdout.toString()).not.toMatch(/[A-Za-z0-9_-]{32}/);
});
