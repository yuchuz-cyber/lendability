import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { judge, nextAction, allowedTarget, healthUrl } from "../lib/uptime.ts";

const body = (o: object) => JSON.stringify({ ok: true, env: "production", commit: "abc1234", db: "ok", ...o });

test("healthy production answer is up", () => {
  const v = judge({ status: 200, body: body({}) }, "production");
  assert.equal(v.up, true);
  assert.equal(v.commit, "abc1234");
});

test("down: 503, database down, no answer, not JSON, wrong environment", () => {
  assert.equal(judge({ status: 503, body: body({ ok: false, db: "down" }) }).up, false);
  assert.match(judge({ status: 503, body: body({ ok: false, db: "down" }) }).reason, /503.*down/);
  assert.equal(judge({ status: 200, body: body({ db: "unconfigured" }) }).up, false);
  assert.match(judge({ error: "TimeoutError" }).reason, /TimeoutError/);
  assert.equal(judge({ status: 200, body: "<html>Deployment not found</html>" }).up, false);
  assert.match(judge({ status: 200, body: body({ env: "staging" }) }, "production").reason, /wrong environment/);
  assert.equal(judge({ status: 200, body: body({ env: "staging" }) }).up, true, "no expected env given");
});

test("one alert issue: open on first failure, quiet while down, close on recovery", () => {
  assert.equal(nextAction(false, false), "open");
  assert.equal(nextAction(false, true), "none");
  assert.equal(nextAction(true, true), "close");
  assert.equal(nextAction(true, false), "none");
});

test("only our own https sites are monitored", () => {
  assert.equal(allowedTarget("https://lendability.app"), true);
  assert.equal(allowedTarget("https://staging.lendability.app"), true);
  assert.equal(allowedTarget("https://lendability-git-staging-yuchuz-7430.vercel.app"), true);
  assert.equal(allowedTarget("http://lendability.app"), false);
  assert.equal(allowedTarget("https://lendability.app.evil.com"), false);
  assert.equal(allowedTarget("https://example.com"), false);
  assert.equal(allowedTarget("not a url"), false);
  assert.equal(healthUrl("https://lendability.app/some/page"), "https://lendability.app/api/health");
});

test("workflow is hourly, read-only on code, idle until UPTIME_URL is set, and never deploys", () => {
  const wf = readFileSync(".github/workflows/uptime.yml", "utf8").split("\n").filter((l) => !l.trim().startsWith("#")).join("\n");
  assert.match(wf, /cron: "\d+ \* \* \* \*"/, "hourly schedule");
  assert.match(wf, /contents: read/);
  assert.match(wf, /issues: write/);
  assert.match(wf, /vars\.UPTIME_URL != ''/, "skips when no URL is configured");
  assert.doesNotMatch(wf, /secrets\.(?!GITHUB_TOKEN)/, "uses no secrets besides the built-in token");
  assert.doesNotMatch(wf, /vercel|deploy|supabase/i);
});
