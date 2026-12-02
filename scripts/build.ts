import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = resolve(root, "dist/ripple");
const compiled = Bun.spawnSync(
  [process.execPath, "build", "--compile", resolve(root, "src/index.ts"), "--outfile", output],
  { cwd: root, stdout: "inherit", stderr: "inherit" },
);
if (compiled.exitCode !== 0) process.exit(compiled.exitCode || 1);

// Compiling mutates Bun's Mach-O image and can invalidate its inherited signature.
// An ad-hoc signature makes the local artifact executable without a signing account.
if (process.platform === "darwin") {
  const signed = Bun.spawnSync(
    ["/usr/bin/codesign", "--force", "--sign", "-", output],
    { stdout: "inherit", stderr: "inherit" },
  );
  if (signed.exitCode !== 0) process.exit(signed.exitCode || 1);
}
