import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { splitByProd, checkMigrationOrder, envNamesIn, migrationDelta, releaseReport, unlistedEnv, ENV_VARS } from "../lib/release.ts";

test("env scan finds process.env, env. and env[...] reads", () => {
  assert.deepEqual(envNamesIn(`process.env.FOO; env.BAR_2; env["BAZ"]; myenv.no; process.env.lower`), ["BAR_2", "BAZ", "FOO"]);
});

test("every env var the app reads is listed for production", () => {
  const walk = (d: string): string[] => readdirSync(d).flatMap((f) => {
    const p = join(d, f);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx|mjs|js)$/.test(f) ? [p] : [];
  });
  const files = ["app", "lib", "components", "scripts"].flatMap(walk).concat("middleware.ts", "next.config.mjs");
  const names = [...new Set(files.flatMap((f) => envNamesIn(readFileSync(f, "utf8"))))];
  assert.deepEqual(unlistedEnv(names), []);
  assert.equal(new Set(ENV_VARS.map((v) => v.name)).size, ENV_VARS.length);
});

test("migrations: contiguous numbering, bad names and gaps are caught", () => {
  assert.deepEqual(checkMigrationOrder(readdirSync("supabase/migrations")), []);
  assert.deepEqual(checkMigrationOrder(["0001_a.sql", "0002_b.sql"]), []);
  assert.match(checkMigrationOrder(["0001_a.sql", "0003_c.sql"])[0], /expected number 0002/);
  assert.match(checkMigrationOrder(["0001_a.sql", "2_b.sql"]).join(), /name must look like/);
});

test("migration delta: new files to apply in order, edits to shipped ones are errors", () => {
  const d = migrationDelta("A\tsupabase/migrations/0006_x.sql\nA\tsupabase/migrations/0005_y.sql\nM\tsupabase/migrations/0002_z.sql\n");
  assert.deepEqual(d.toApply, ["0005_y.sql", "0006_x.sql"]);
  assert.deepEqual(d.changedOnMain, ["0002_z.sql (M)"]);
  assert.deepEqual(migrationDelta(""), { toApply: [], changedOnMain: [] });
});

test("report passes clean and fails on any problem", () => {
  const clean = releaseReport({ commits: ["abc one"], toApply: ["0005_y.sql"], changedOnMain: [], orderProblems: [], unlisted: [] });
  assert.equal(clean.ok, true);
  assert.match(clean.text, /0005_y\.sql/);
  assert.match(clean.text, /PASS/);
  const bad = releaseReport({ commits: [], toApply: [], changedOnMain: ["0002_z.sql (M)"], orderProblems: [], unlisted: ["NEW_KEY"] });
  assert.equal(bad.ok, false);
  assert.match(bad.text, /NEW_KEY/);
});

test("migrations already run on prod are not listed to apply again", () => {
  assert.deepEqual(splitByProd(["0003_a.sql", "0004_b.sql", "0005_c.sql"], 4), { already: ["0003_a.sql", "0004_b.sql"], pending: ["0005_c.sql"] });
  const r = releaseReport({ commits: [], toApply: ["0004_b.sql", "0005_c.sql"], changedOnMain: [], orderProblems: [], unlisted: [], prodApplied: 4 });
  assert.match(r.text, /already applied to lendability-prod: 0004_b\.sql/);
  assert.doesNotMatch(r.text.split("in this order:")[1], /0004/);
});
