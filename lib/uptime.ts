// Uptime monitor: pure helpers used by scripts/uptime.ts, the hourly GitHub
// Actions workflow (.github/workflows/uptime.yml) and tests.
// The monitor reads only GET /api/health, which carries no user data.

export type Probe = { status: number; body: string } | { error: string };
export type Verdict = { up: boolean; reason: string; commit?: string; env?: string };

// Up means: HTTP 200, a JSON body with ok true and db "ok", and (when given)
// the environment we expect, so a staging build on the production URL counts as down.
export function judge(p: Probe, expectEnv?: string): Verdict {
  if ("error" in p) return { up: false, reason: `no answer (${p.error})` };
  let j: { ok?: unknown; db?: unknown; env?: unknown; commit?: unknown };
  try { j = JSON.parse(p.body); } catch { return { up: false, reason: `HTTP ${p.status}, not the health JSON` }; }
  const env = typeof j.env === "string" ? j.env : undefined;
  const commit = typeof j.commit === "string" ? j.commit : undefined;
  if (p.status !== 200 || j.ok !== true) return { up: false, reason: `HTTP ${p.status}, database ${String(j.db ?? "unknown")}`, env, commit };
  if (j.db !== "ok") return { up: false, reason: `database ${String(j.db)}`, env, commit };
  if (expectEnv && env !== expectEnv) return { up: false, reason: `wrong environment: ${env ?? "none"} (expected ${expectEnv})`, env, commit };
  return { up: true, reason: "healthy", env, commit };
}

// One alert issue at a time: open it when the site goes down, leave it alone while
// it stays down (no hourly spam), close it when the site is back.
export type Action = "open" | "close" | "none";
export function nextAction(up: boolean, issueOpen: boolean): Action {
  if (!up && !issueOpen) return "open";
  if (up && issueOpen) return "close";
  return "none";
}

// Only https URLs on our own domains or the staging deployment are monitored.
export function allowedTarget(url: string): boolean {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    return u.hostname === "lendability.app" || u.hostname.endsWith(".lendability.app") ||
      u.hostname === "lendability-git-staging-yuchuz-7430.vercel.app";
  } catch { return false; }
}

export function healthUrl(base: string): string {
  return new URL("/api/health", base).toString();
}
