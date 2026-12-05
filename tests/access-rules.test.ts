import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Static guard for the security review: every table any migration creates must
// have row-level security turned on, and per-user tables must scope by auth.uid().
const dir = join(import.meta.dirname, "..", "supabase", "migrations");
const sql = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()
  .map((f) => readFileSync(join(dir, f), "utf8")).join("\n").toLowerCase();

const created = [...sql.matchAll(/create table (?:if not exists )?public\.(\w+)/g)].map((m) => m[1]);
const rls = new Set([...sql.matchAll(/alter table public\.(\w+) enable row level security/g)].map((m) => m[1]));

test("migrations create the expected tables", () => {
  assert.ok(created.length >= 9, `found ${created.length} tables`);
});

test("every table has row-level security enabled", () => {
  const missing = created.filter((t) => !rls.has(t));
  assert.deepEqual(missing, [], `tables without RLS: ${missing.join(", ")}`);
});

test("per-user tables only grant access to the row owner", () => {
  for (const t of ["profiles", "workspaces", "documents", "consents", "activity_log"]) {
    const policies = [...sql.matchAll(new RegExp(`create policy "[^"]+" on public\\.${t}\\b[^;]*;`, "g"))].map((m) => m[0]);
    assert.ok(policies.length > 0, `${t} has no policies`);
    for (const p of policies) {
      assert.match(p, /to authenticated/, `${t} policy not limited to signed-in users`);
      assert.match(p, /auth\.uid\(\)/, `${t} policy not scoped to the owner`);
    }
  }
});

test("no policy grants anonymous read access to user data", () => {
  const anonReads = [...sql.matchAll(/create policy "[^"]+" on public\.(\w+) for (select|all) to [^;]*\banon\b[^;]*;/g)]
    .map((m) => m[1]).filter((t) => t !== "lender_programs");
  assert.deepEqual(anonReads, []);
});

test("documents bucket policies are limited to the owner's folder", () => {
  const bucket = [...sql.matchAll(/create policy "documents bucket:[^"]+" on storage\.objects[^;]*;/g)].map((m) => m[0]);
  assert.equal(bucket.length, 3);
  for (const p of bucket) {
    assert.match(p, /to authenticated/);
    assert.match(p, /auth\.uid\(\)/);
  }
});
