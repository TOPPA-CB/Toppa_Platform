// Rule 7 early warning: lists source files over 350 lines (ESLint fails them at 500).
// Generated files, tests and migrations are exempt.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const WARN_AT = 350;
const SKIP_DIRS = new Set(["node_modules", ".next", ".git", "coverage", "migrations"]);
const EXEMPT = [/\.generated\.ts$/, /database\.types\.ts$/, /\.test\.tsx?$/];

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* walk(path);
    else if (/\.(ts|tsx|mjs|js)$/.test(name) && !EXEMPT.some((re) => re.test(name))) yield path;
  }
}

let warned = 0;
for (const root of ["apps", "packages", "scripts"]) {
  for (const file of walk(root)) {
    const lines = readFileSync(file, "utf8")
      .split("\n")
      .filter((l) => l.trim() !== "").length;
    if (lines > WARN_AT) {
      console.warn(`warning: ${file} has ${lines} lines (aim for under ${WARN_AT}; 500 fails)`);
      warned++;
    }
  }
}
if (warned === 0) console.log(`File sizes OK (all under ${WARN_AT} lines).`);
