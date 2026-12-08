import { test } from "node:test";
import assert from "node:assert/strict";
import { accessFor, can, cheapestPlanFor, billingEnabled, ALL_FEATURES } from "../lib/entitlements.ts";

const now = new Date("2026-12-20T12:00:00Z");
const live = { now, billing: true };

test("billing off: every account gets every feature, even after the trial or canceled", () => {
  for (const plan of ["trial", "starter", "file", "canceled", "bogus", null]) {
    const a = accessFor({ plan, trial_ends_at: "2026-12-01T00:00:00Z" }, { now, billing: false });
    assert.deepEqual(a.features, ALL_FEATURES, String(plan));
  }
  assert.deepEqual(accessFor(null, { now, billing: false }).features, ALL_FEATURES);
});

test("billing is off unless BILLING_ENABLED is exactly true", () => {
  assert.equal(billingEnabled({}), false);
  assert.equal(billingEnabled({ BILLING_ENABLED: "1" }), false);
  assert.equal(billingEnabled({ BILLING_ENABLED: "true" }), true);
});

test("billing on: an active trial unlocks everything, an expired one nothing", () => {
  const active = accessFor({ plan: "trial", trial_ends_at: "2026-12-30T00:00:00Z" }, live);
  assert.equal(active.trialActive, true);
  assert.ok(can(active, "condition_reader"));
  const expired = accessFor({ plan: "trial", trial_ends_at: "2026-12-19T00:00:00Z" }, live);
  assert.equal(expired.trialActive, false);
  assert.equal(expired.features.length, 0);
  assert.equal(accessFor({ plan: "trial", trial_ends_at: null }, live).features.length, 0);
});

test("billing on: each plan unlocks what help/plans.md promises", () => {
  const starter = accessFor({ plan: "starter" }, live);
  assert.ok(can(starter, "advisor") && can(starter, "credit_report"));
  assert.ok(!can(starter, "lenders") && !can(starter, "documents"));
  const pro = accessFor({ plan: "pro" }, live);
  assert.ok(can(pro, "advisor") && can(pro, "lenders") && can(pro, "quote_decoder"));
  assert.ok(!can(pro, "loan_tracker"));
  const op = accessFor({ plan: "operator" }, live);
  assert.deepEqual([...op.features].sort(), [...ALL_FEATURES].sort());
  const file = accessFor({ plan: "file" }, live);
  assert.ok(can(file, "documents") && can(file, "lenders") && can(file, "quote_decoder"));
  assert.ok(!can(file, "loan_tracker"));
  assert.equal(accessFor({ plan: "canceled" }, live).features.length, 0);
});

test("unknown plan values are treated as a trial, never as a paid plan", () => {
  const a = accessFor({ plan: "operator'; drop table profiles;--", trial_ends_at: "2026-12-01T00:00:00Z" }, live);
  assert.equal(a.plan, "trial");
  assert.equal(a.features.length, 0);
});

test("upgrade prompts name the cheapest plan with the feature", () => {
  assert.equal(cheapestPlanFor("advisor"), "starter");
  assert.equal(cheapestPlanFor("lenders"), "pro");
  assert.equal(cheapestPlanFor("closing_watch"), "operator");
});
