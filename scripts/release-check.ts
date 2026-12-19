// Usage: npm run release-check [-- <base> <head>] [--prod-applied 0004]
//   defaults: origin/main origin/staging; --prod-applied is the last migration already run on lendability-prod
// Read-only: reads git history and source files. Deploys nothing, touches no database.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { checkMigrationOrder, envNamesIn, migrationDelta, releaseReport, unlistedEnv } from "../lib/release.ts";

const argv = process.argv.slice(2);
const pa = argv.indexOf("--prod-applied");
const prodApplied = pa >= 0 ? Number(argv[pa + 1]) : 0;
const [base = "origin/main", head = "origin/staging"] = argv.filter((a, i) => !a.startsWith("--") && (pa < 0 || i !== pa + 1));
const git = (...a: string[]) => execFileSync("git", a, { encoding: "utf8" }).trim();

const commits = git("log", "--oneline", "--no-merges", `${base}..${head}`).split("\n").filter(Boolean);
const { toApply, changedOnMain } = migrationDelta(git("diff", "--name-status", `${base}..${head}`, "--", "supabase/migrations"));
const orderProblems = checkMigrationOrder(readdirSync("supabase/migrations"));

function walk(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) { if (f !== "node_modules" && !f.startsWith(".")) walk(p, out); }
    else if (/\.(ts|tsx|mjs|js)$/.test(f)) out.push(p);
  }
  return out;
}
const files = ["app", "lib", "components", "scripts"].flatMap((d) => walk(d)).concat("middleware.ts", "next.config.mjs");
const names = [...new Set(files.flatMap((f) => envNamesIn(readFileSync(f, "utf8"))))];

const { ok, text } = releaseReport({ commits, toApply, changedOnMain, orderProblems, unlisted: unlistedEnv(names), prodApplied });
console.log(`Release check: ${base}..${head}\n`);
console.log(text);
process.exit(ok ? 0 : 1);
