/**
 * Wave 1 local route smoke.
 * Never starts Next if port 3000 is busy (or otherwise).
 * Uses ensureReady via tests/local-route-inventory.test.ts (fs.existsSync of critical page.tsx paths).
 */
import { spawnSync } from "node:child_process";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 3000;

function portBusy(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", () => resolve(true));
    server.once("listening", () => {
      server.close(() => resolve(false));
    });
    server.listen(port, "127.0.0.1");
  });
}

const busy = await portBusy(PORT);
if (busy) {
  console.log(`port ${PORT} busy — not starting a server; running route inventory only`);
} else {
  console.log(`port ${PORT} free — still not starting a server; running route inventory via ensureReady`);
}

const inventory = path.join("tests", "local-route-inventory.test.ts");
const tsxBin = path.join(root, "node_modules", "tsx", "dist", "cli.mjs");
const result = spawnSync(process.execPath, [tsxBin, "--test", inventory], {
  cwd: root,
  stdio: "inherit",
  env: process.env,
  windowsHide: true,
});

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}

console.log(
  JSON.stringify(
    {
      ok: true,
      portBusy: busy,
      startedServer: false,
      inventory: "tests/local-route-inventory.test.ts",
      pages: ["my", "cart", "education", "payments/return"],
    },
    null,
    2,
  ),
);
