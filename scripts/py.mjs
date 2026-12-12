// Runs the backend virtualenv's Python on Windows, macOS and Linux.
// Usage: node scripts/py.mjs [--cwd <dir>] <python args...>
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
let cwd = root;
if (args[0] === "--cwd") {
  cwd = resolve(root, args[1]);
  args.splice(0, 2);
}
const venv = join(root, "backend", ".venv");
const candidates = process.platform === "win32" ? [join(venv, "Scripts", "python.exe")] : [join(venv, "bin", "python")];
const python = candidates.find(existsSync) ?? (process.platform === "win32" ? "python" : "python3");
const result = spawnSync(python, args, { cwd, stdio: "inherit" });
process.exit(result.status ?? 1);
