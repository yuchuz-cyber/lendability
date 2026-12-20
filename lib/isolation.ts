// Database isolation check: what an anonymous visitor (publishable key, nobody
// signed in) can read from a Supabase project. Read-only: GET requests on every
// table and one storage list call; nothing is written. Tables come from the
// migrations, so a new table is checked automatically.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export type Res = { status: number; body: string };
export type Check = { name: string; ok: boolean; detail: string };
export type Fetcher = (path: string, init?: RequestInit) => Promise<Res>;

// Tables an anonymous visitor may read, and the rule each row must meet.
export const PUBLIC_TABLES: Partial<Record<string, (row: Record<string, unknown>) => boolean>> = {
  lender_programs: (row) => row.active === true
};

export function tablesFromMigrations(dir = join(import.meta.dirname, "..", "supabase", "migrations")): string[] {
  const sql = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()
    .map((f) => readFileSync(join(dir, f), "utf8")).join("\n").toLowerCase();
  return [...new Set([...sql.matchAll(/create table (?:if not exists )?public\.(\w+)/g)].map((m) => m[1]))];
}

function rows(body: string): unknown[] | null {
  try { const j = JSON.parse(body); return Array.isArray(j) ? j : null; } catch { return null; }
}

// Private table: an empty list (row-level security hid everything) or a refusal both pass.
export function checkPrivateTable(table: string, r: Res): Check {
  const name = `anon cannot read ${table}`;
  if (r.status === 401 || r.status === 403) return { name, ok: true, detail: `refused (HTTP ${r.status})` };
  const list = r.status === 200 ? rows(r.body) : null;
  if (list && list.length === 0) return { name, ok: true, detail: "0 rows visible" };
  if (list) return { name, ok: false, detail: `${list.length} row(s) visible to anonymous visitors` };
  return { name, ok: false, detail: `unexpected HTTP ${r.status}` };
}

export function checkPublicTable(table: string, r: Res, rule: (row: Record<string, unknown>) => boolean): Check {
  const name = `anon reads only allowed ${table} rows`;
  const list = r.status === 200 ? rows(r.body) : null;
  if (!list) return { name, ok: false, detail: `unexpected HTTP ${r.status}` };
  const bad = list.filter((x) => !rule(x as Record<string, unknown>)).length;
  return { name, ok: bad === 0, detail: bad ? `${bad} row(s) break the public rule` : `${list.length} row(s), all allowed` };
}

export function checkBucket(r: Res): Check {
  const name = "anon cannot list the documents bucket";
  if (r.status >= 400 && r.status < 500) return { name, ok: true, detail: `refused (HTTP ${r.status})` };
  const list = r.status === 200 ? rows(r.body) : null;
  if (list && list.length === 0) return { name, ok: true, detail: "0 files visible" };
  if (list) return { name, ok: false, detail: `${list.length} file(s) visible to anonymous visitors` };
  return { name, ok: false, detail: `unexpected HTTP ${r.status}` };
}

export async function runIsolation(get: Fetcher, tables = tablesFromMigrations()): Promise<Check[]> {
  const out: Check[] = [];
  for (const t of tables) {
    const rule = PUBLIC_TABLES[t];
    const r = await get(`/rest/v1/${t}?select=*&limit=${rule ? 1000 : 1}`);
    out.push(rule ? checkPublicTable(t, r, rule) : checkPrivateTable(t, r));
  }
  out.push(checkBucket(await get("/storage/v1/object/list/documents", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ prefix: "", limit: 1 })
  })));
  return out;
}

export function summary(checks: Check[]): string {
  const lines = checks.map((c) => `${c.ok ? "PASS" : "FAIL"}  ${c.name}: ${c.detail}`);
  const failed = checks.filter((c) => !c.ok).length;
  return [...lines, "", failed ? `${failed} of ${checks.length} checks FAILED` : `All ${checks.length} checks passed`].join("\n");
}
