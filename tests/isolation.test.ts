import { test } from "node:test";
import assert from "node:assert/strict";
import { checkPrivateTable, checkPublicTable, checkBucket, runIsolation, tablesFromMigrations, PUBLIC_TABLES, type Res } from "../lib/isolation.ts";

const res = (status: number, body: unknown = []): Res => ({ status, body: typeof body === "string" ? body : JSON.stringify(body) });

test("tables come from the migrations, including every per-user table", () => {
  const t = tablesFromMigrations();
  for (const name of ["profiles", "workspaces", "documents", "consents", "activity_log", "support_tickets", "waitlist", "lender_programs", "lender_program_checks"]) assert.ok(t.includes(name), name);
});

test("private table: empty list or refusal passes; any visible row fails", () => {
  assert.equal(checkPrivateTable("profiles", res(200, [])).ok, true);
  assert.equal(checkPrivateTable("lender_program_checks", res(401, { message: "permission denied" })).ok, true);
  const leak = checkPrivateTable("documents", res(200, [{ id: 1 }]));
  assert.equal(leak.ok, false);
  assert.match(leak.detail, /1 row/);
  assert.equal(checkPrivateTable("waitlist", res(500, "oops")).ok, false);
  assert.equal(checkPrivateTable("waitlist", res(404, { message: "not found" })).ok, false);
});

test("public lender programs: only active rows may be visible", () => {
  const rule = PUBLIC_TABLES.lender_programs!;
  assert.equal(checkPublicTable("lender_programs", res(200, [{ active: true }, { active: true }]), rule).ok, true);
  assert.equal(checkPublicTable("lender_programs", res(200, [{ active: true }, { active: false }]), rule).ok, false);
  assert.equal(checkPublicTable("lender_programs", res(401), rule).ok, false);
});

test("documents bucket: refusal or empty list passes, any file fails", () => {
  assert.equal(checkBucket(res(400, { error: "not found" })).ok, true);
  assert.equal(checkBucket(res(200, [])).ok, true);
  assert.equal(checkBucket(res(200, [{ name: "u1/file.pdf" }])).ok, false);
});

test("runIsolation uses only GET for tables and one list call, and catches a leak", async () => {
  const calls: { path: string; method: string }[] = [];
  const get = async (path: string, init: RequestInit = {}) => {
    calls.push({ path, method: init.method ?? "GET" });
    if (path.startsWith("/rest/v1/lender_programs")) return res(200, [{ active: true }]);
    if (path.startsWith("/rest/v1/workspaces")) return res(200, [{ user_id: "x" }]);
    return res(200, []);
  };
  const checks = await runIsolation(get, ["profiles", "workspaces", "lender_programs"]);
  assert.equal(checks.length, 4);
  assert.deepEqual(checks.filter((c) => !c.ok).map((c) => c.name), ["anon cannot read workspaces"]);
  assert.ok(calls.filter((c) => c.path.startsWith("/rest/")).every((c) => c.method === "GET"));
  assert.deepEqual(calls.filter((c) => c.method !== "GET").map((c) => c.path), ["/storage/v1/object/list/documents"]);
});
