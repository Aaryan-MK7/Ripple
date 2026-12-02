import { expect, test } from "bun:test";
import { existsSync, mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

function runCli(args: string[], home: string, overrides: NodeJS.ProcessEnv = {}) {
  const env: NodeJS.ProcessEnv = { ...process.env, RIPPLE_HOME: home, ...overrides };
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
  expect(result.stdout.toString()).toContain("see what a change sets in motion");
  expect(result.stdout.toString()).toContain("workbench");
});

test("workbench and its alias print the canonical URL without creating state", () => {
  for (const command of ["workbench", "dashboard"]) {
    const home = join(mkdtempSync(join(tmpdir(), "ripple-print-")), "unused-state");
    const result = runCli([command, "--print"], home, { RIPPLE_PORT: "18745" });
    expect(result.exitCode).toBe(0);
    expect(result.stdout.toString().trim()).toBe("http://127.0.0.1:18745/workbench");
    expect(existsSync(home)).toBe(false);
  }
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
