// Builds what the deploy ships:
//   dist/x-ui        the compiled Go panel binary (frontend embedded)
//   dist/server.mjs  the launcher the platform boots
//   dist/service.mjs the service declaration the launcher imports
//
// It bootstraps its own toolchain when one is missing, so the same script
// works on a developer machine, in CI (which has Go and gcc) and in a bare
// container: the frontend's npm dependencies, the Go toolchain and gcc are
// fetched only when absent.
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(import.meta.dirname, "..");
const distDir = path.join(root, "dist");
const goVersion = "1.27.4";

function run(cmd, args, opts = {}) {
  execFileSync(cmd, args, { stdio: "inherit", cwd: root, ...opts });
}

function have(cmd) {
  return spawnSync(cmd, ["--version"], { encoding: "utf8" }).status === 0;
}

// --- Frontend -------------------------------------------------------------
// The Vite build outputs to internal/web/dist, which the Go binary embeds.
const frontendDir = path.join(root, "frontend");
if (!existsSync(path.join(frontendDir, "node_modules"))) {
  run("npm", ["ci", "--no-audit", "--no-fund"], { cwd: frontendDir });
}
run("npm", ["run", "build"], { cwd: frontendDir });

// --- Go toolchain ----------------------------------------------------------
function goToolchain() {
  const local = path.join(root, ".cache", `go${goVersion}`, "bin", "go");
  if (existsSync(local)) return local;
  if (have("go")) return "go";
  const arch = { x64: "amd64", arm64: "arm64" }[process.arch];
  if (process.platform !== "linux" || !arch) {
    throw new Error(`no Go toolchain and no prebuilt one for ${process.platform}/${process.arch}`);
  }
  const url = `https://go.dev/dl/go${goVersion}.linux-${arch}.tar.gz`;
  const toolchainDir = path.join(root, ".cache", `go${goVersion}`);
  mkdirSync(path.join(root, ".cache"), { recursive: true });
  run("curl", ["-fL", url, "-o", path.join(root, ".cache", "go.tar.gz")]);
  mkdirSync(toolchainDir, { recursive: true });
  run("tar", ["-xzf", path.join(root, ".cache", "go.tar.gz"), "-C", toolchainDir, "--strip-components", "1"]);
  return path.join(toolchainDir, "bin", "go");
}

// --- C compiler ------------------------------------------------------------
// The CGo SQLite driver needs one; Compute's build image and CI have gcc.
if (!have("gcc")) {
  const apt = (args) => {
    for (const prefix of [["sudo", "-n"], []]) {
      const probe = spawnSync(prefix[0], [...prefix.slice(1), "true"], { stdio: "ignore" });
      if (probe.status === 0) {
        const result = spawnSync(prefix[0], [...prefix.slice(1), "apt-get", ...args], {
          stdio: "inherit",
          env: { ...process.env, DEBIAN_FRONTEND: "noninteractive" },
        });
        if (result.status === 0) return true;
      }
    }
    return false;
  };
  if (!apt(["update", "-qq"]) || !apt(["install", "-y", "-qq", "gcc", "libc6-dev"])) {
    throw new Error("gcc is required to build the panel (the CGo SQLite driver needs a C compiler)");
  }
}

// --- Panel binary ----------------------------------------------------------
mkdirSync(distDir, { recursive: true });
run(goToolchain(), ["build", "-o", path.join(distDir, "x-ui"), "."], {
  env: { ...process.env, CGO_ENABLED: "1", GOTOOLCHAIN: "local" },
});

// --- Launcher and service declaration --------------------------------------
copyFileSync(path.join(root, "server.mjs"), path.join(distDir, "server.mjs"));
copyFileSync(path.join(root, "service.mjs"), path.join(distDir, "service.mjs"));

console.log("build: dist/ is ready (x-ui, server.mjs, service.mjs)");
