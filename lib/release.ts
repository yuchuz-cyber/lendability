// Launch build release check: pure helpers used by scripts/release-check.ts and tests.
// Read-only. Nothing here touches a database, Vercel or GitHub.

export type EnvVar = { name: string; scope: "public" | "server"; needed: "always" | "feature"; note: string };

// Every environment variable the app reads. A test fails if code reads one that is not listed,
// so a new setting can't reach production without someone deciding where it is set.
export const ENV_VARS: EnvVar[] = [
  { name: "NEXT_PUBLIC_SUPABASE_URL", scope: "public", needed: "always", note: "Supabase project URL (prod: lendability-prod)" },
  { name: "NEXT_PUBLIC_SUPABASE_ANON_KEY", scope: "public", needed: "always", note: "Supabase publishable key" },
  { name: "NEXT_PUBLIC_APP_ENV", scope: "public", needed: "always", note: "staging or production; drives noindex and health" },
  { name: "NEXT_PUBLIC_SITE_URL", scope: "public", needed: "always", note: "https://lendability.app in production" },
  { name: "ANTHROPIC_API_KEY", scope: "server", needed: "feature", note: "text advisor; off without it" },
  { name: "ANTHROPIC_MODEL", scope: "server", needed: "feature", note: "optional model override" },
  { name: "VOICE_ENABLED", scope: "server", needed: "feature", note: "voice advisor switch; leave unset for launch" },
  { name: "ELEVENLABS_API_KEY", scope: "server", needed: "feature", note: "voice advisor; off without it" },
  { name: "ELEVENLABS_VOICE_ID", scope: "server", needed: "feature", note: "optional voice choice" },
  { name: "ELEVENLABS_STT_MODEL", scope: "server", needed: "feature", note: "optional" },
  { name: "ELEVENLABS_TTS_MODEL", scope: "server", needed: "feature", note: "optional" },
  { name: "BILLING_ENABLED", scope: "server", needed: "feature", note: "leave unset until Stripe is verified" },
  { name: "STRIPE_SECRET_KEY", scope: "server", needed: "feature", note: "billing only; live key in production" },
  { name: "STRIPE_WEBHOOK_SECRET", scope: "server", needed: "feature", note: "billing only" },
  { name: "SUPABASE_SERVICE_ROLE_KEY", scope: "server", needed: "feature", note: "billing webhook and lender refresh only" },
  { name: "VERCEL_GIT_COMMIT_SHA", scope: "server", needed: "always", note: "set by Vercel automatically" },
  { name: "NODE_ENV", scope: "server", needed: "always", note: "set by Next.js automatically" }
];

const ENV_RE = /\b(?:process\.)?env(?:\.([A-Z][A-Z0-9_]+)|\[\s*["']([A-Z][A-Z0-9_]+)["']\s*\])/g;

export function envNamesIn(source: string): string[] {
  const out = new Set<string>();
  for (const m of source.matchAll(ENV_RE)) out.add(m[1] ?? m[2]);
  return [...out].sort();
}

export function unlistedEnv(names: string[]): string[] {
  const known = new Set(ENV_VARS.map((v) => v.name));
  return names.filter((n) => !known.has(n));
}

const MIG_RE = /^(\d{4})_[a-z0-9_]+\.sql$/;

// Migrations must be numbered 0001, 0002, ... with no gaps or repeats and sensible names.
export function checkMigrationOrder(files: string[]): string[] {
  const problems: string[] = [];
  const sql = files.filter((f) => f.endsWith(".sql")).sort();
  sql.forEach((f, i) => {
    const m = f.match(MIG_RE);
    if (!m) { problems.push(`${f}: name must look like 0007_short_name.sql`); return; }
    const want = String(i + 1).padStart(4, "0");
    if (m[1] !== want) problems.push(`${f}: expected number ${want}`);
  });
  return problems;
}

// Given `git diff --name-status main..staging -- supabase/migrations`, list migrations that are new
// (to apply to prod after the merge, in order) and any already on main that were changed or removed
// (never allowed: production has already run them).
export function migrationDelta(nameStatus: string): { toApply: string[]; changedOnMain: string[] } {
  const toApply: string[] = [];
  const changedOnMain: string[] = [];
  for (const line of nameStatus.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const [status, ...paths] = line.split(/\s+/);
    const file = paths[paths.length - 1].split("/").pop()!;
    if (!file.endsWith(".sql")) continue;
    if (status === "A") toApply.push(file);
    else changedOnMain.push(`${file} (${status})`);
  }
  return { toApply: toApply.sort(), changedOnMain };
}

// Migrations numbered at or below `prodApplied` were already run on lendability-prod by hand.
export function splitByProd(toApply: string[], prodApplied: number): { already: string[]; pending: string[] } {
  const n = (f: string) => Number(f.slice(0, 4));
  return { already: toApply.filter((f) => n(f) <= prodApplied), pending: toApply.filter((f) => n(f) > prodApplied) };
}

export function releaseReport(r: { commits: string[]; toApply: string[]; changedOnMain: string[]; orderProblems: string[]; unlisted: string[]; prodApplied?: number }): { ok: boolean; text: string } {
  const lines: string[] = [];
  lines.push(`Commits on staging not yet on main: ${r.commits.length}`);
  for (const c of r.commits) lines.push(`  ${c}`);
  lines.push("");
  const { already, pending } = splitByProd(r.toApply, r.prodApplied ?? 0);
  if (already.length) lines.push(`New on main but already applied to lendability-prod: ${already.join(", ")}`);
  lines.push(pending.length ? "Migrations to apply to lendability-prod after the merge and staging check, in this order:" : "No new migrations for production.");
  for (const m of pending) lines.push(`  ${m}`);
  const errors = [
    ...r.changedOnMain.map((m) => `migration already on main was changed or removed: ${m}`),
    ...r.orderProblems,
    ...r.unlisted.map((n) => `code reads ${n}, which is not in lib/release.ts ENV_VARS`)
  ];
  lines.push("");
  lines.push("Production settings the code reads:");
  for (const v of ENV_VARS) lines.push(`  ${v.needed === "always" ? "required" : "optional"}  ${v.name}: ${v.note}`);
  lines.push("");
  lines.push(errors.length ? `FAIL (${errors.length})` : "PASS");
  for (const e of errors) lines.push(`  ✗ ${e}`);
  return { ok: errors.length === 0, text: lines.join("\n") };
}
