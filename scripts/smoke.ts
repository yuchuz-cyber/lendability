// Usage: npm run smoke -- https://lendability-git-staging-yuchuz-7430.vercel.app
//        npm run smoke -- https://lendability.app --prod
// Read-only. Exits 1 if any check fails.
import { runSmoke, summary, type Res } from "../lib/smoke.ts";

const args = process.argv.slice(2);
const base = args.find((a) => a.startsWith("http"));
const prod = args.includes("--prod");
if (!base) { console.error("Give the site URL, e.g. npm run smoke -- https://lendability.app --prod"); process.exit(2); }

const fetcher = async (path: string, init: RequestInit = {}): Promise<Res> => {
  const r = await fetch(new URL(path, base), { redirect: "follow", ...init });
  return { status: r.status, headers: r.headers, body: await r.text(), location: r.headers.get("location") };
};

const checks = await runSmoke(fetcher, prod);
console.log(`Smoke test: ${base} (${prod ? "production" : "staging"})\n`);
console.log(summary(checks));
process.exit(checks.every((c) => c.ok) ? 0 : 1);
