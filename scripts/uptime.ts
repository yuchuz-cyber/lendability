// Usage: npm run uptime -- https://lendability.app [--env production] [--retry-after 60]
// Read-only: one GET of /api/health, retried once after a pause before calling it down.
// Prints one JSON line {up, reason, env, commit, url}. Exit 0 up, 1 down, 2 bad usage.
import { judge, healthUrl, allowedTarget, type Probe } from "../lib/uptime.ts";

const args = process.argv.slice(2);
const base = args.find((a) => a.startsWith("http"));
const opt = (name: string) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const expectEnv = opt("--env");
const retryAfter = Number(opt("--retry-after") ?? "60");
if (!base || !allowedTarget(base)) { console.error("Give an https lendability.app or staging URL, e.g. npm run uptime -- https://lendability.app --env production"); process.exit(2); }

const url = healthUrl(base);
async function probe(): Promise<Probe> {
  try {
    const r = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15000), headers: { "user-agent": "lendability-uptime" } });
    return { status: r.status, body: await r.text() };
  } catch (e) { return { error: e instanceof Error ? e.name : "fetch failed" }; }
}

let v = judge(await probe(), expectEnv);
if (!v.up && retryAfter > 0) {
  await new Promise((r) => setTimeout(r, retryAfter * 1000));
  v = judge(await probe(), expectEnv);
}
console.log(JSON.stringify({ ...v, url }));
process.exit(v.up ? 0 : 1);
