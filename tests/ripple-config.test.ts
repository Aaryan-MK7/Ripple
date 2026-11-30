import { expect, test } from "bun:test";
import { homedir } from "node:os";
import { join } from "node:path";

function readConfiguration(overrides: Record<string, string> = {}) {
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (key.startsWith("RIPPLE_") || key.startsWith("NERVEPLANE_")) delete env[key];
  }
  const result = Bun.spawnSync(
    [process.execPath, "--eval", `
      const config = await import("./src/config.ts");
      console.log(JSON.stringify({
        home: config.RIPPLE_HOME,
        database: config.DB_PATH,
        port: config.DEFAULT_PORT,
        scan: config.SCAN_MODE,
      }));
    `],
    { cwd: join(import.meta.dir, ".."), env: { ...env, ...overrides } },
  );
  expect(result.exitCode).toBe(0);
  return JSON.parse(result.stdout.toString()) as {
    home: string;
    database: string;
    port: number;
    scan: string;
  };
}

test("Ripple defaults are isolated from the original product's home and port", () => {
  const config = readConfiguration({
    NERVEPLANE_HOME: "/tmp/unrelated-application",
    NERVEPLANE_PORT: "7777",
  });
  expect(config.home).toBe(join(homedir(), ".ripple"));
  expect(config.database).toBe(join(homedir(), ".ripple", "ripple.db"));
  expect(config.port).toBe(7735);
  expect(config.scan).toBe("block");
});

test("Ripple honors its explicit state and daemon configuration", () => {
  const config = readConfiguration({
    RIPPLE_HOME: "/tmp/ripple-config-override",
    RIPPLE_PORT: "8844",
    RIPPLE_SCAN: "warn",
  });
  expect(config.home).toBe("/tmp/ripple-config-override");
  expect(config.database).toBe("/tmp/ripple-config-override/ripple.db");
  expect(config.port).toBe(8844);
  expect(config.scan).toBe("warn");
});
