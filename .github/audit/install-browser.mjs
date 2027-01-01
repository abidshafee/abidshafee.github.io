import { spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const auditDirectory = dirname(fileURLToPath(import.meta.url));
const result = spawnSync(
  process.execPath,
  [resolve(auditDirectory, "node_modules", "playwright", "cli.js"), "install", "chromium", "--no-shell"],
  {
    cwd: auditDirectory,
    env: {
      ...process.env,
      PLAYWRIGHT_BROWSERS_PATH: resolve(auditDirectory, ".cache", "ms-playwright"),
    },
    stdio: "inherit",
  },
);

if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
