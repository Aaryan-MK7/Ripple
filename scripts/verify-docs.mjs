import { createServer } from "node:http";
import { readFile, mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { resolve, extname, sep, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL("../docs/.vitepress/dist/", import.meta.url));
const output = process.env.RIPPLE_DOCS_ARTIFACTS ?? await mkdtemp(join(tmpdir(), "ripple-docs-"));
const mime = {
  ".html": "text/html", ".js": "application/javascript", ".css": "text/css",
  ".svg": "image/svg+xml", ".woff2": "font/woff2", ".json": "application/json",
};
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (!url.pathname.startsWith("/Ripple/")) { res.writeHead(404).end(); return; }
  let name = decodeURIComponent(url.pathname.slice("/Ripple/".length));
  if (!name || name.endsWith("/")) name += "index.html";
  else if (!extname(name)) name += ".html";
  const path = resolve(root, name);
  if (!path.startsWith(resolve(root) + sep)) { res.writeHead(403).end(); return; }
  try {
    const data = await readFile(path);
    res.writeHead(200, { "Content-Type": mime[extname(path)] ?? "application/octet-stream" }).end(data);
  } catch { res.writeHead(404).end(); }
});

await mkdir(output, { recursive: true });
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
let browser;
const errors = [];
const findings = [];
let checks = 0;
try {
  browser = await chromium.launch({ channel: process.env.RIPPLE_BROWSER_CHANNEL || undefined, headless: true });
  const axe = await readFile(require.resolve("axe-core/axe.min.js"), "utf8");
  for (const colorScheme of ["light", "dark"]) {
    const context = await browser.newContext({ colorScheme, reducedMotion: "reduce" });
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    for (const width of [1440, 390]) {
      for (const route of ["", "workflows/first-impact"]) {
        await page.setViewportSize({ width, height: 1000 });
        const response = await page.goto(`http://127.0.0.1:${server.address().port}/Ripple/${route}`);
        assert.equal(response.status(), 200);
        await page.locator(".VPContent").waitFor();
        await page.evaluate(() => document.fonts.ready);
        assert.match(await page.title(), /Ripple/);
        assert.equal(await page.locator("html").evaluate((html) => html.classList.contains("dark")), colorScheme === "dark");
        const size = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth }));
        assert.ok(size.scroll <= size.width + 1, JSON.stringify({ route, colorScheme, size }));
        await page.addScriptTag({ content: axe });
        const result = await page.evaluate(async () => (await window.axe.run(document, {
          runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] },
        })).violations.map(({ id, nodes }) => ({
          id, nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
        })));
        if (result.length) findings.push({ route, colorScheme, width, result });
        if (width === 1440) {
          await page.screenshot({ path: join(output, `${route ? "workflow" : "home"}-${colorScheme}.png`), fullPage: true });
        }
        checks++;
      }
    }
    await context.close();
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(findings, [], JSON.stringify(findings));
  const result = { documentationChecks: checks, accessibilityScans: checks, uncaughtErrors: errors, violations: findings, screenshots: output };
  await writeFile(join(output, "results.json"), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
} finally {
  if (findings.length) {
    await writeFile(join(output, "accessibility-findings.json"), JSON.stringify(findings, null, 2));
  }
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
