import { createServer } from "node:http";
import { readFile, readdir, mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { resolve, extname, sep, join, relative } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL("../docs/.vitepress/dist/", import.meta.url));
const source = fileURLToPath(new URL("../docs/", import.meta.url));
const output = process.env.RIPPLE_DOCS_ARTIFACTS ?? await mkdtemp(join(tmpdir(), "ripple-docs-"));
const mime = {
  ".html": "text/html", ".js": "application/javascript", ".css": "text/css",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg",
  ".webp": "image/webp", ".woff2": "font/woff2", ".json": "application/json",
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
const base = `http://127.0.0.1:${server.address().port}/Ripple/`;
async function documentRoutes(directory) {
  const routes = [];
  for (const item of await readdir(directory, { withFileTypes: true })) {
    if (item.name.startsWith(".") || ["node_modules", "public"].includes(item.name)) continue;
    const path = join(directory, item.name);
    if (item.isDirectory()) routes.push(...await documentRoutes(path));
    else if (item.name.endsWith(".md")) {
      const name = relative(source, path).split(sep).join("/").replace(/\.md$/, "");
      routes.push(name === "index" ? "" : name.replace(/\/index$/, "/"));
    }
  }
  return routes.sort();
}
const routes = await documentRoutes(source);
let browser;
const errors = [];
const findings = [];
const checkedLinks = new Set();
const responses = new Map();
const interactions = [];
let imagesChecked = 0;
let checks = 0;
let passed = false;
try {
  browser = await chromium.launch({ channel: process.env.RIPPLE_BROWSER_CHANNEL || undefined, headless: true });
  const axe = await readFile(require.resolve("axe-core/axe.min.js"), "utf8");
  for (const colorScheme of ["light", "dark"]) {
    const context = await browser.newContext({ colorScheme, reducedMotion: "reduce" });
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    for (const width of [1440, 390]) {
      for (const route of routes) {
        await page.setViewportSize({ width, height: 1000 });
        const response = await page.goto(`${base}${route}`);
        assert.equal(response.status(), 200, route);
        await page.locator(".VPContent").waitFor();
        await page.evaluate(() => document.fonts.ready);
        assert.match(await page.title(), /Ripple/);
        assert.ok(await page.locator(".VPContent h1").count(), `Missing page heading: ${route}`);
        assert.equal(await page.locator("html").evaluate((html) => html.classList.contains("dark")), colorScheme === "dark");
        const size = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth }));
        assert.ok(size.scroll <= size.width + 1, JSON.stringify({ route, colorScheme, size }));
        const images = await page.locator("img").evaluateAll(async (images) => {
          await Promise.all(images.map(async (image) => {
            image.loading = "eager";
            try { await image.decode(); } catch { /* Report the exact image below. */ }
          }));
          return images.map((image) => ({ src: image.currentSrc || image.src, alt: image.getAttribute("alt"), loaded: image.complete && image.naturalWidth > 0 }));
        });
        for (const image of images) {
          assert.ok(image.loaded, `Image did not load: ${JSON.stringify({ route, image })}`);
          assert.notEqual(image.alt, null, `Missing image alt: ${image.src}`);
        }
        imagesChecked += images.length;
        // One DOM pass per route checks both handbook navigation and authored links.
        if (colorScheme === "light" && width === 1440) {
          const links = await page.locator("a[href]").evaluateAll((links) => links.map((link) => link.href));
          for (const href of links) {
            const target = new URL(href);
            if (target.origin !== new URL(base).origin || checkedLinks.has(target.href)) continue;
            assert.ok(target.pathname.startsWith("/Ripple/"), `Link escapes configured base: ${target.href}`);
            const requestUrl = `${target.origin}${target.pathname}${target.search}`;
            if (!responses.has(requestUrl)) {
              const linked = await context.request.get(requestUrl);
              assert.equal(linked.status(), 200, `Broken local link on ${route}: ${target.href}`);
              responses.set(requestUrl, {
                type: linked.headers()["content-type"] ?? "",
                body: await linked.text(),
              });
            }
            const linked = responses.get(requestUrl);
            if (target.hash && linked.type.includes("text/html")) {
              const exists = await page.evaluate(({ html, id }) => {
                const document = new DOMParser().parseFromString(html, "text/html");
                return Boolean(document.getElementById(id));
              }, { html: linked.body, id: decodeURIComponent(target.hash.slice(1)) });
              assert.ok(exists, `Broken local anchor on ${route}: ${target.href}`);
            }
            checkedLinks.add(target.href);
          }
        }
        await page.addScriptTag({ content: axe });
        const result = await page.evaluate(async () => (await window.axe.run(document, {
          runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] },
        })).violations.map(({ id, nodes }) => ({
          id, nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
        })));
        if (result.length) findings.push({ route, colorScheme, width, result });
        if (["", "workflows/first-impact", "reference/http-api"].includes(route)) {
          await page.screenshot({ path: join(output, `${route.replaceAll("/", "-") || "home"}-${colorScheme}-${width}.png`), fullPage: true });
        }
        checks++;
      }
      console.log(`Documentation routes verified: ${routes.length}, ${colorScheme}, ${width}px`);
    }
    // Exercise the built local index, not a stubbed search response.
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto(base);
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.locator(".VPLocalSearchBox input").fill("billing");
    const hit = page.locator(".VPLocalSearchBox a.result").first();
    await hit.waitFor();
    const destination = new URL(await hit.getAttribute("href"), base);
    await page.keyboard.press("Enter");
    await page.waitForURL(destination.href);
    assert.equal(await page.locator(".VPLocalSearchBox").count(), 0);
    interactions.push(`${colorScheme}: local search and keyboard result navigation`);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${base}reference/http-api`);
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    const sidebar = page.locator(".VPSidebar");
    await sidebar.getByRole("link", { name: "Workbench tour", exact: true }).click();
    await page.waitForURL(`${base}workflows/workbench-tour`);
    await page.waitForFunction(() => !document.querySelector(".VPSidebar")?.classList.contains("open"));
    interactions.push(`${colorScheme}: mobile handbook menu and route navigation`);
    await context.close();
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(findings, [], JSON.stringify(findings));
  passed = true;
} finally {
  const result = {
    passed, routes, documentationChecks: checks, accessibilityScans: checks,
    localLinksAndAnchors: checkedLinks.size, loadedImageChecks: imagesChecked,
    interactions, uncaughtErrors: errors, violations: findings, screenshots: output,
  };
  await writeFile(join(output, "results.json"), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
  if (findings.length) {
    await writeFile(join(output, "accessibility-findings.json"), JSON.stringify(findings, null, 2));
  }
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
