// The launcher the platform boots. It reads the service's dependencies and
// reserved port through the declaration, then starts the compiled Go panel
// (dist/x-ui) with the panel's own environment variables set from them.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";

import service from "./service.mjs";

const { db } = service.load();
const port = service.port();

// Everything the panel writes (its SQLite fallback files, logs, the xray
// binary folder) lives under one data directory beside the launcher.
const dataDir = path.join(import.meta.dirname, "data");
for (const dir of ["db", "log", "bin"]) {
  mkdirSync(path.join(dataDir, dir), { recursive: true });
}

const child = spawn(path.join(import.meta.dirname, "x-ui"), {
  stdio: "inherit",
  env: {
    ...process.env,
    XUI_DB_TYPE: "postgres",
    XUI_DB_DSN: db.url,
    XUI_PORT: String(port),
    XUI_DB_FOLDER: path.join(dataDir, "db"),
    XUI_LOG_FOLDER: path.join(dataDir, "log"),
    XUI_BIN_FOLDER: path.join(dataDir, "bin"),
  },
});

for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"]) {
  process.on(signal, () => {
    child.kill(signal);
  });
}
child.on("exit", (code, signal) => {
  process.exit(code === null ? (signal ? 1 : 0) : code);
});
