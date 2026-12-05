import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { mkdir, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

// This fixture seeds SQLite directly and never starts sensing or provider workers.
const home = await mkdtemp(join(tmpdir(), "ripple-doc-images-"));
const output = fileURLToPath(new URL("../docs/public/images/", import.meta.url));
await mkdir(output, { recursive: true });
const fixture = spawn(process.env.BUN_BIN ?? "bun", [
  fileURLToPath(new URL("./fixtures/workbench-server.ts", import.meta.url)),
], {
  env: {
    ...process.env,
    RIPPLE_HOME: home,
    RIPPLE_MEMORY: "keyword",
    RIPPLE_VERIFY_PORT: "0",
    RIPPLE_VERIFY_SEED: "1",
    RIPPLE_VERIFY_DOCS: "1",
  },
  stdio: ["ignore", "pipe", "pipe"],
});
let browser;
try {
  const base = await new Promise((resolve, reject) => {
    let stdout = "";
    const timer = setTimeout(() => reject(new Error("Documentation fixture startup timed out")), 15000);
    fixture.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
      const match = stdout.match(/verification fixture: (http:\/\/127\.0\.0\.1:\d+)\/workbench/);
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
    fixture.stderr.on("data", (chunk) => process.stderr.write(chunk));
    fixture.once("error", (error) => { clearTimeout(timer); reject(error); });
    fixture.once("exit", (code) => { clearTimeout(timer); reject(new Error(`Documentation fixture exited ${code}`)); });
  });
  browser = await chromium.launch({ channel: process.env.RIPPLE_BROWSER_CHANNEL || undefined, headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" });
  await page.goto(`${base}/workbench`);
  await page.waitForFunction(() => document.querySelector(".page-footer")?.textContent.includes("Snapshot"));
  const nav = (name) => page.getByRole("navigation", { name: "Workspace" }).getByRole("button", { name });
  await nav(/Impact lab/).click();
  await page.locator(".service-list").getByRole("button", { name: "billing", exact: true }).click();
  await page.waitForFunction(() => document.querySelector(".impact-origin h2")?.textContent === "billing");
  assert.deepEqual(await page.locator(".impact-metrics strong").allTextContents(), ["01", "01", "01", "02"]);
  await page.screenshot({ path: join(output, "workbench-impact.png"), fullPage: true });
  await nav(/Attention/).click();
  await page.getByText("Version the billing response", { exact: true }).waitFor();
  await page.screenshot({ path: join(output, "workbench-attention.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await nav(/Workspace pulse/).click();
  const size = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth }));
  assert.ok(size.scroll <= size.width + 1, "Mobile workbench must not overflow");
  await page.screenshot({ path: join(output, "workbench-mobile.png"), fullPage: true });
  console.log(JSON.stringify({ source: "isolated synthetic SQLite fixture; no providers", images: output }, null, 2));
} finally {
  await browser?.close();
  fixture.kill("SIGTERM");
}
