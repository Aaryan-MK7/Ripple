/**
 * Tier-A runner: plays every scenario under three arms and prints + writes the
 * results table. Deterministic.
 *   C0       = uncoordinated (no Ripple)
 *   C1-detect = reactive Ripple (today): warns an agent only if a teammate's
 *               change was sensed in time
 *   C1-plan  = proactive planner: disjoint scopes + merge order decided up front
 *
 *   bun run labs/scenarios/run.ts
 *
 * Writes a fresh simulation report. It does not import historical findings or
 * claim that the simulated outcomes establish live-agent performance.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { initBenchDb, runScenarioAllConditions, type AllConditions, type Outcome } from "./harness.ts";
import { SCENARIOS } from "./scenarios.ts";

function pct(n: number): string {
  return Number.isNaN(n) ? "—" : `${Math.round(n * 100)}%`;
}
const tick = (b: boolean) => (b ? "✅" : "❌");

async function main() {
  initBenchDb();
  const rows: AllConditions[] = [];
  for (const s of SCENARIOS) rows.push(await runScenarioAllConditions(s));

  const arms: Array<["c0" | "c1" | "c1plan", string]> = [
    ["c0", "C0"],
    ["c1", "C1-detect"],
    ["c1plan", "C1-plan"],
  ];
  const sum = (sel: (o: Outcome) => number, arm: "c0" | "c1" | "c1plan") => rows.reduce((n, r) => n + sel(r[arm]), 0);
  const ctsr = (arm: "c0" | "c1" | "c1plan") => rows.filter((r) => r[arm].ctsr).length;

  const lines: string[] = [];
  lines.push("# Ripple scenario lab — Tier-A results (deterministic)", "");
  lines.push("Three simulated arms: **C0** no routing · **C1-detect** reactive warnings · **C1-plan** planned scopes. These fixtures model edit choices; they do not measure real coding-agent quality.", "");
  lines.push("| scenario | dep class | CTSR (C0/detect/plan) | merge conflicts | wasted LOC | routing hit (plan) | merge-order ok |");
  lines.push("|---|---|---|---|---|---|---|");
  for (const { c0, c1, c1plan } of rows) {
    const dep = SCENARIOS.find((s) => s.name === c0.scenario)!.dependencyClass;
    lines.push(
      `| ${c0.scenario} | ${dep} | ${tick(c0.ctsr)}/${tick(c1.ctsr)}/${tick(c1plan.ctsr)} | ${c0.mergeConflicts}/${c1.mergeConflicts}/${c1plan.mergeConflicts} | ${c0.wastedLoc}/${c1.wastedLoc}/${c1plan.wastedLoc} | ${pct(c1plan.routingHit)} | ${tick(c1plan.mergeOrderCorrect)} |`,
    );
  }
  lines.push("");
  lines.push("**Aggregate (C0 → C1-detect → C1-plan):**", "");
  lines.push(`- CTSR: **${arms.map(([a]) => `${ctsr(a)}/${rows.length}`).join(" → ")}**`);
  lines.push(`- Merge conflicts: **${arms.map(([a]) => sum((o) => o.mergeConflicts, a)).join(" → ")}**`);
  lines.push(`- Wasted LOC: **${arms.map(([a]) => sum((o) => o.wastedLoc, a)).join(" → ")}**`);
  lines.push("");
  lines.push("_The harness drives Ripple sensing, detection, routing, and planning with deterministic edit choices. Live-provider experiments are separate and opt-in; this report contains no live-provider findings._");

  const generated = lines.join("\n") + "\n";
  process.stdout.write(generated);

  const path = join(import.meta.dir, "results.md");
  writeFileSync(path, generated);
  process.stdout.write(`\nwrote fresh simulation report: ${path}\n`);
}

await main();
