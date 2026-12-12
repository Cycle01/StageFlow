// One-time setup (MAP.md §8.1): backend/.venv + requirements, npm install in mobile/ and organizer-web/.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const run = (cmd, args, cwd = root) => {
  console.log(`\n> ${cmd} ${args.join(" ")}  (${cwd})`);
  const r = spawnSync(cmd, args, { cwd, stdio: "inherit", shell: process.platform === "win32" });
  if (r.status !== 0) process.exit(r.status ?? 1);
};
const win = process.platform === "win32";
const venv = join(root, "backend", ".venv");
const venvPython = win ? join(venv, "Scripts", "python.exe") : join(venv, "bin", "python");
if (!existsSync(venvPython)) run(win ? "py" : "python3", [...(win ? ["-3.12"] : []), "-m", "venv", venv]);
run(venvPython, ["-m", "pip", "install", "-r", join(root, "backend", "requirements.txt")]);
for (const app of ["organizer-web", "mobile"]) {
  if (existsSync(join(root, app, "package.json"))) run("npm", ["install"], join(root, app));
}
console.log("\nSetup done. Next: npm run dev");
