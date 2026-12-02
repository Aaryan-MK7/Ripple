import { test, expect } from "bun:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { installClaudeCode } from "../src/install/claude-code.ts";

function tmp() {
  return mkdtempSync(join(tmpdir(), "ripple-install-"));
}

test("default install: PreToolUse + SessionStart hooks + instructions + CLAUDE.md import, no .mcp.json", () => {
  const dir = tmp();
  installClaudeCode(dir);

  const settings = JSON.parse(readFileSync(join(dir, ".claude", "settings.json"), "utf8"));
  expect(settings.hooks.PreToolUse[0].matcher).toContain("Edit");
  expect(settings.hooks.SessionStart[0].hooks[0].command).toContain("session-start");
  expect(settings.hooks.Stop[0].hooks[0].command).toContain("stop-check");
  expect(existsSync(join(dir, ".claude", "ripple-instructions.md"))).toBe(true);
  expect(readFileSync(join(dir, "CLAUDE.md"), "utf8")).toContain("@.claude/ripple-instructions.md");
  expect(existsSync(join(dir, ".mcp.json"))).toBe(false); // MCP is registered via `claude mcp add`
});

test("global install writes into ~/.claude (user scope), not the project", () => {
  const home = tmp(); // isolated home so we never touch the real ~/.claude
  const res = installClaudeCode("/some/repo", { global: true, home });
  const userClaude = join(home, ".claude");

  const settings = JSON.parse(readFileSync(join(userClaude, "settings.json"), "utf8"));
  expect(settings.hooks.PreToolUse[0].command ?? settings.hooks.PreToolUse[0].hooks?.[0]?.command).toBeDefined();
  expect(settings.hooks.SessionStart[0].hooks[0].command).toContain("session-start");
  expect(existsSync(join(userClaude, "ripple-instructions.md"))).toBe(true);
  // user-scope CLAUDE.md uses a relative import that resolves under ~/.claude
  expect(readFileSync(join(userClaude, "CLAUDE.md"), "utf8")).toContain("@ripple-instructions.md");
  // nothing under the project, and the MCP note recommends user scope
  expect(existsSync(join("/some/repo", ".claude"))).toBe(false);
  expect(res.files.every((f) => f.startsWith(home))).toBe(true);
  expect(res.notes.some((n) => n.includes("--scope user"))).toBe(true);
});

test("CLAUDE.md import is idempotent across re-runs", () => {
  const dir = tmp();
  installClaudeCode(dir);
  installClaudeCode(dir);
  const matches = readFileSync(join(dir, "CLAUDE.md"), "utf8").match(/ripple-instructions\.md/g) ?? [];
  expect(matches.length).toBe(1);
});

test("installed Ripple guidance separates evidence, handoff, and owner authority", () => {
  const dir = tmp();
  installClaudeCode(dir);
  const instructions = readFileSync(join(dir, ".claude", "ripple-instructions.md"), "utf8");
  expect(instructions).toContain("Ripple workbench");
  expect(instructions).toContain("owner_verified: true");
  expect(instructions).toContain("episode");
  expect(instructions).toContain("credentials");
});

test("--with-mcp writes a project .mcp.json with the ripple server", () => {
  const dir = tmp();
  const res = installClaudeCode(dir, { withMcp: true });
  expect(existsSync(join(dir, ".mcp.json"))).toBe(true);
  const mcp = JSON.parse(readFileSync(join(dir, ".mcp.json"), "utf8"));
  expect(mcp.mcpServers.ripple).toBeDefined();
  expect(res.mcpRegistered).toBe(true);
});

test("--print is a dry run that writes nothing", () => {
  const dir = tmp();
  const res = installClaudeCode(dir, { print: true });
  expect(res.files.length).toBeGreaterThan(0); // reports intended files
  expect(readdirSync(dir).length).toBe(0); // but writes none
});
