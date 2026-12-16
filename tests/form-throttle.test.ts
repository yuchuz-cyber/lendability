import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { THROTTLED } from "../lib/origin.ts";

const root = join(import.meta.dirname, "..");
const sql = readFileSync(join(root, "supabase", "migrations", "0006_public_form_throttle.sql"), "utf8").toLowerCase();

test("both public tables get a throttle trigger before insert", () => {
  assert.match(sql, /create trigger support_tickets_throttle before insert on public\.support_tickets/);
  assert.match(sql, /create trigger waitlist_throttle before insert on public\.waitlist/);
});

test("throttle functions count as owner with an empty search_path and are locked from the API", () => {
  for (const fn of ["throttle_support_ticket", "throttle_waitlist"]) {
    assert.match(sql, new RegExp(`function public\\.${fn}\\(\\) returns trigger\\s+language plpgsql security definer set search_path = ''`));
    assert.match(sql, new RegExp(`revoke execute on function public\\.${fn}\\(\\) from public, anon, authenticated`));
  }
});

test("limits match the documented values and raise the shared error code", () => {
  assert.match(sql, /interval '1 hour'\) >= 5/);
  assert.match(sql, /interval '10 minutes'\) >= 100/);
  assert.match(sql, /interval '10 minutes'\) >= 500/);
  assert.equal(THROTTLED, "LD429");
  assert.equal((sql.match(/errcode = 'ld429'/g) || []).length, 3);
});

test("both form routes answer 429 when the database throttles", () => {
  for (const r of ["waitlist", "support"]) {
    const src = readFileSync(join(root, "app", "api", r, "route.ts"), "utf8");
    assert.match(src, /error\?\.code === THROTTLED\) return NextResponse\.json\([^)]*status: 429/s);
  }
});
