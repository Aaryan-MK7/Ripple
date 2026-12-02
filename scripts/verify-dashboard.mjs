import { chromium } from "playwright";
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync } from "node:fs";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { tmpdir } from "node:os";
const require = createRequire(import.meta.url);

const home = mkdtempSync(join(tmpdir(), "ripple-browser-run."));
const artifactDir = process.env.RIPPLE_VERIFY_ARTIFACTS ?? join(home, "artifacts");
mkdirSync(artifactDir, { recursive: true });
const server = spawn(process.env.BUN_BIN ?? "bun", [fileURLToPath(new URL("./fixtures/dashboard-server.ts", import.meta.url))], {
  env: { ...process.env, RIPPLE_HOME: home, RIPPLE_MEMORY: "keyword", RIPPLE_VERIFY_SEED: "1", RIPPLE_VERIFY_PORT: "0" },
  stdio: ["ignore", "pipe", "pipe"],
});
let browser;
const errors = [];
const axe = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const checks = [];
const violations = [];
let baseUrl = "";
try {
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Fixture startup timed out")), 15000);
    server.stdout.on("data", (chunk) => {
      const match = chunk.toString().match(/verification fixture: (http:\/\/127\.0\.0\.1:\d+)\/dashboard/);
      if (match) { baseUrl = match[1]; clearTimeout(timeout); resolve(); }
    });
    server.stderr.on("data", (chunk) => process.stderr.write(chunk));
    server.once("exit", (code) => reject(new Error(`Fixture exited ${code}`)));
  });
  browser = await chromium.launch({ channel: process.env.RIPPLE_BROWSER_CHANNEL || undefined, headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  const nav = (name) => page.getByRole("navigation", { name: "Workspace" }).getByRole("button", { name });
  const waitLoaded = async () => {
    await page.goto(`${baseUrl}/dashboard`);
    await page.waitForFunction(() => document.querySelector(".page-footer")?.textContent.includes("Snapshot"));
    await page.waitForSelector(".service-tile");
  };
  const layout = async (label) => {
    const result = await page.evaluate(() => ({
      width: window.innerWidth,
      scroll: document.documentElement.scrollWidth,
    }));
    assert.ok(result.scroll <= result.width + 1, `${label}: overflow ${JSON.stringify(result)}`);
  };
  const accessibility = async (label) => {
    await page.evaluate(axe);
    const result = await page.evaluate(async () => (await window.axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] },
    })).violations.map((violation) => ({
      id: violation.id, impact: violation.impact,
      nodes: violation.nodes.map((node) => ({ target: node.target, summary: node.failureSummary })),
    })));
    if (result.length) violations.push({ label, result });
  };
  await waitLoaded();
  assert.equal(await page.title(), "Ripple — Change-impact workbench");
  await page.screenshot({ path: `${artifactDir}/pulse-desktop.png`, fullPage: true });
  await page.keyboard.press("Tab");
  assert.equal(await page.locator(":focus").textContent(), "Skip to workspace");
  await page.keyboard.press("Enter");
  assert.equal(await page.locator(":focus").getAttribute("id"), "workspace");
  checks.push("Keyboard skip link and title");

  for (const width of [1440, 1024, 768, 680, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [name, label] of [
      [/Workspace pulse/, "pulse"], [/Impact lab/, "impact"], [/Attention/, "attention"],
      [/Agents & work/, "coordination"], [/Signal log/, "activity"], [/Conversations/, "messages"],
    ]) {
      await nav(name).click();
      if (label === "impact") await page.waitForSelector(".impact-origin");
      await layout(`${label}-${width}`);
      if (width === 1440 || width === 390) await accessibility(`${label}-${width}`);
    }
    console.log(`Responsive and accessibility pass completed at ${width}px`);
  }
  checks.push("36 responsive view/size checks; 12 axe accessibility scans");
  await page.setViewportSize({ width: 1440, height: 1000 });
  await nav(/Impact lab/).click();
  await page.locator(".service-list").getByRole("button", { name: "billing", exact: true }).click();
  await page.waitForFunction(() => document.querySelector(".impact-origin h2")?.textContent === "billing");
  assert.deepEqual(await page.locator(".impact-metrics strong").allTextContents(), ["01", "01", "01", "02"]);
  assert.equal(await page.locator(".consumer").count(), 3);
  assert.match(await page.locator(".consumer").nth(1).textContent(), /transitively consumes billing via checkout/);
  await page.screenshot({ path: `${artifactDir}/impact-desktop.png`, fullPage: true });
  for (const name of ["isolated", " spaced ", "api+α/β%?&"]) {
    await page.locator(".service-list button").filter({ hasText: name.trim() }).click();
    await page.waitForFunction((value) => document.querySelector(".impact-origin h2")?.textContent === value, name);
  }
  checks.push("Actual impact API, evidence, disconnected and encoded service names");

  await nav(/Attention/).click();
  await page.getByRole("button", { name: "Mark resolved", exact: true }).first().click();
  await page.waitForFunction(() => document.querySelector("main > .panel")?.querySelectorAll(".work-card").length === 1);
  await page.getByRole("button", { name: "Dismiss", exact: true }).first().click();
  await page.getByRole("heading", { name: "No open conflicts." }).waitFor();
  const decisionAction = page.getByRole("button", { name: "Set active", exact: true });
  if (await decisionAction.count()) {
    await decisionAction.click();
    await page.getByText("Decision status updated.", { exact: false }).waitFor();
    checks.push("Decision draft status action");
  }
  checks.push("Conflict resolve and dismiss actions");

  await nav(/Conversations/).click();
  await page.getByLabel("Recipient", { exact: true }).selectOption("agent-web");
  await page.getByLabel("Message", { exact: true }).fill("Inspect the downstream adapter.");
  await page.getByRole("button", { name: "Send message", exact: false }).click();
  await page.getByRole("status").filter({ hasText: "Message sent." }).waitFor();
  await page.locator(".message p").filter({ hasText: "Inspect the downstream adapter." }).waitFor();
  await page.getByLabel("Reply as operator", { exact: true }).fill("Follow-up context for the same thread.");
  await page.getByRole("button", { name: "Send reply", exact: false }).click();
  await page.getByRole("status").filter({ hasText: "Reply sent." }).waitFor();
  await page.locator(".message p").filter({ hasText: "Follow-up context for the same thread." }).waitFor();
  await page.getByLabel("Subject", { exact: false }).fill("Contract rollout");
  await page.getByLabel("Announcement", { exact: true }).fill("Please coordinate the billing rollout.");
  await page.getByRole("button", { name: "Broadcast announcement", exact: false }).click();
  await page.getByRole("status").filter({ hasText: "Announcement delivered to 3 agents." }).waitFor();
  checks.push("Real chat send/reply/broadcast round trips");

  // A slow write must not erase text or replace a newly selected conversation.
  let entered;
  const started = new Promise((resolve) => { entered = resolve; });
  let finish;
  const release = new Promise((resolve) => { finish = resolve; });
  await page.route("**/api/v1/chat/send", async (route) => { entered(); await release; await route.continue(); });
  await page.getByLabel("Message", { exact: true }).fill("Original draft to send.");
  await page.getByRole("button", { name: "Send message", exact: false }).click();
  await started;
  await page.getByLabel("Message", { exact: true }).fill("New unsent draft must survive.");
  await page.getByLabel("Recipient", { exact: true }).selectOption("agent-ui");
  finish();
  await page.getByRole("status").filter({ hasText: "Message sent." }).waitFor();
  assert.equal(await page.getByLabel("Message", { exact: true }).inputValue(), "New unsent draft must survive.");
  assert.equal(await page.getByLabel("Recipient", { exact: true }).inputValue(), "agent-ui");
  await page.unroute("**/api/v1/chat/send");
  checks.push("Slow-write draft preservation");

  await page.route("**/api/v1/chat/send", (route) => route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ error: "Test rejection: draft preserved" }) }));
  await page.getByRole("button", { name: "Send message", exact: false }).click();
  await page.getByRole("alert").filter({ hasText: "Test rejection" }).waitFor();
  assert.equal(await page.getByLabel("Message", { exact: true }).inputValue(), "New unsent draft must survive.");
  await page.unroute("**/api/v1/chat/send");
  checks.push("Rejected write error and preserved draft");

  let failThreads = true;
  await page.route("**/api/v1/chat/threads", (route) => failThreads
    ? route.fulfill({ status: 503, contentType: "application/json", body: '{"error":"Thread-list temporarily unavailable"}' })
    : route.continue());
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "Thread-list temporarily unavailable" }).waitFor();
  failThreads = false;
  await page.getByRole("button", { name: "Retry messages", exact: true }).click();
  await page.waitForFunction(() => !document.querySelector(".panel .banner.error"));
  assert.ok(await page.locator(".thread-list button").count() >= 2);
  await page.unroute("**/api/v1/chat/threads");
  checks.push("Thread-list refresh failure and retry recovery");

  await context.setOffline(true);
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "Workspace data could not refresh." }).waitFor();
  await context.setOffline(false);
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "Workspace data could not refresh." }).waitFor({ state: "hidden" });
  checks.push("Offline stale-snapshot warning and recovery");

  // Deliberately mocked empty snapshot verifies setup guidance; populated tests above use real endpoints.
  await page.route("**/api/v1/dashboard", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ agents: [], tasks: [], events: [], conflicts: [], decisions: [], services: [], contracts: [] }) }));
  await nav(/Workspace pulse/).click();
  await page.getByRole("button", { name: "Refresh", exact: true }).click();
  await page.getByRole("heading", { name: "Your system starts here." }).waitFor();
  await accessibility("empty-pulse");
  await page.setViewportSize({ width: 390, height: 844 });
  await layout("empty-mobile");
  await page.screenshot({ path: `${artifactDir}/pulse-mobile.png`, fullPage: true });
  checks.push("Empty-state setup guidance");
  assert.deepEqual(errors, [], `Uncaught page errors: ${errors.join("\n")}`);
  assert.deepEqual(violations, [], `Accessibility violations: ${JSON.stringify(violations)}`);
  const result = { passed: checks, screenshots: artifactDir, uncaughtErrors: errors };
  writeFileSync(join(artifactDir, "results.json"), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
} finally {
  if (violations.length) { console.log(JSON.stringify({ accessibilityFindings: violations }, null, 2)); writeFileSync(`${artifactDir}/accessibility-findings.json`, JSON.stringify(violations, null, 2)); }
  await browser?.close();
  server.kill("SIGTERM");
}
