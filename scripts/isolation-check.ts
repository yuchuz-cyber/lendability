// Usage: npm run isolation-check -- <supabase-project-url> <publishable-key>
// Uses only the public publishable (anon) key. Read-only. Exits 1 if any check fails.
// Run on lendability-staging before release and on lendability-prod right after
// its migrations are applied (docs/launch-release.md, step 2).
import { runIsolation, summary, type Res } from "../lib/isolation.ts";

const [base, key] = process.argv.slice(2);
if (!base?.startsWith("https://") || !key) {
  console.error("Give the Supabase project URL and publishable key, e.g. npm run isolation-check -- https://<ref>.supabase.co <publishable-key>");
  process.exit(2);
}
if (/service_role|^sb_secret_/.test(key)) { console.error("Refusing a secret or service-role key: this check must run as an anonymous visitor."); process.exit(2); }

const get = async (path: string, init: RequestInit = {}): Promise<Res> => {
  const r = await fetch(new URL(path, base), { ...init, headers: { ...(init.headers as Record<string, string>), apikey: key, authorization: `Bearer ${key}` } });
  return { status: r.status, body: await r.text() };
};

const checks = await runIsolation(get);
console.log(`Isolation check (anonymous visitor): ${base}\n`);
console.log(summary(checks));
process.exit(checks.every((c) => c.ok) ? 0 : 1);
