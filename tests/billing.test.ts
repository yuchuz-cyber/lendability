import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { billingReady, checkoutParams, handleEvent, nextPlan, planOf, stripeKey, trialEndFor, verifySignature, type BillingProfile, type BillingStore, type Subscription } from "../lib/billing.ts";
import { accessFor, ALL_FEATURES } from "../lib/entitlements.ts";

const now = new Date("2026-12-20T12:00:00Z");
const past = "2026-12-01T00:00:00Z", future = "2026-12-30T00:00:00Z";
const USER = "11111111-2222-4333-8444-555555555555";
const sub = (plan: string, status = "active", created = 1): Subscription => ({ id: `sub_${created}`, status, created, items: { data: [{ price: { lookup_key: `lendability_${plan}`, metadata: { plan } } }] } });

test("staging accepts only test keys and production only live keys", () => {
  const key = (k: string, e: string) => stripeKey({ STRIPE_SECRET_KEY: k, NEXT_PUBLIC_APP_ENV: e });
  assert.equal(key("sk_test_abc", "staging"), "sk_test_abc");
  assert.equal(key("sk_live_abc", "staging"), null);
  assert.equal(key("rk_live_abc", "staging"), null);
  assert.equal(key("sk_test_abc", "production"), null);
  assert.equal(key("sk_live_abc", "production"), "sk_live_abc");
  assert.equal(stripeKey({}), null);
});

test("billing stays closed until the flag and every secret are set", () => {
  const full = { BILLING_ENABLED: "true", STRIPE_SECRET_KEY: "sk_test_abc", STRIPE_WEBHOOK_SECRET: "w", SUPABASE_SERVICE_ROLE_KEY: "s" };
  assert.equal(billingReady(full), true);
  for (const k of Object.keys(full)) assert.equal(billingReady({ ...full, [k]: undefined }), false, k);
});

test("webhook signatures: valid passes; tampered, stale, wrong-secret and malformed fail", () => {
  const body = '{"type":"x"}', t = Math.floor(now.getTime() / 1000);
  const sign = (secret: string, at = t) => `t=${at},v1=${createHmac("sha256", secret).update(`${at}.${body}`).digest("hex")}`;
  const ok = (b: string, h: string | null, s = "whsec") => verifySignature(b, h, s, now.getTime());
  assert.ok(ok(body, sign("whsec")));
  assert.ok(ok(body, `${sign("old")},${sign("whsec").split(",")[1]}`), "second signature during secret rotation");
  assert.ok(!ok(body + " ", sign("whsec")));
  assert.ok(!ok(body, sign("other")));
  assert.ok(!ok(body, sign("whsec", t - 301)));
  for (const h of [null, "", "t=,v1=", `t=${t}`, `t=${t},v1=zz`]) assert.ok(!ok(body, h), String(h));
  assert.ok(!ok(body, sign(""), ""), "an empty secret never verifies");
});

test("checkout keeps the remaining trial, once, and never cuts it short", () => {
  assert.equal(trialEndFor(future, now), Date.parse(future) / 1000);
  assert.equal(trialEndFor(past, now), null);
  assert.equal(trialEndFor(null, now), null);
  const soon = trialEndFor("2026-12-20T13:00:00Z", now)!;
  assert.ok(soon - now.getTime() / 1000 >= 48 * 3600);
});

test("checkout parameters: subscription vs per file", () => {
  const base = { priceId: "price_1", userId: USER, email: "a@example.com", origin: "https://x.test", now };
  const m = new Map(checkoutParams({ ...base, plan: "pro", trialEndsAt: future }));
  assert.equal(m.get("mode"), "subscription");
  assert.equal(m.get("subscription_data[metadata][user_id]"), USER);
  assert.ok(m.has("subscription_data[trial_end]"));
  assert.equal(m.get("customer_email"), "a@example.com");
  const f = new Map(checkoutParams({ ...base, plan: "file", trialEndsAt: future }));
  assert.equal(f.get("mode"), "payment");
  assert.equal(f.get("customer_creation"), "always");
  assert.ok(![...f.keys()].some(k => k.startsWith("subscription_data")));
  const known = new Map(checkoutParams({ ...base, plan: "file", customer: "cus_1" }));
  assert.equal(known.get("customer"), "cus_1");
  assert.ok(!known.has("customer_email") && !known.has("customer_creation"));
});

test("plan follows Stripe's current subscriptions", () => {
  assert.equal(nextPlan("trial", past, [sub("pro")], now), "pro");
  assert.equal(nextPlan("pro", past, [sub("pro", "past_due")], now), "pro");
  assert.equal(nextPlan("pro", past, [sub("pro", "canceled", 1), sub("operator", "active", 2)], now), "operator");
  assert.equal(nextPlan("pro", past, [sub("pro", "canceled")], now), "canceled");
  assert.equal(nextPlan("pro", past, [sub("pro", "unpaid")], now), "canceled");
  assert.equal(nextPlan("pro", future, [sub("pro", "canceled")], now), "trial", "canceling mid-trial returns to the trial");
  assert.equal(nextPlan("trial", past, [sub("pro", "incomplete")], now), null, "an unfinished payment unlocks nothing");
  assert.equal(nextPlan("trial", past, [sub("bogus")], now), null);
  assert.equal(planOf(sub("file")), null, "per file is never a subscription");
});

function memory(p: Partial<BillingProfile> = {}) {
  const row: BillingProfile = { id: USER, plan: "trial", trial_ends_at: past, stripe_customer_id: null, ...p };
  const store: BillingStore = {
    byId: async id => (id === row.id ? { ...row } : null),
    byCustomer: async c => (c === row.stripe_customer_id ? { ...row } : null),
    save: async (_id, change) => { Object.assign(row, change); }
  };
  return { row, store };
}
const ev = (type: string, object: Record<string, unknown>) => ({ type, data: { object } });

test("webhook: subscribe, repeat, then cancel", async () => {
  const { row, store } = memory();
  const bought = ev("customer.subscription.created", { customer: "cus_1", metadata: { user_id: USER } });
  assert.equal(await handleEvent(bought, store, async () => [sub("pro")], now), "updated");
  assert.deepEqual([row.plan, row.stripe_customer_id], ["pro", "cus_1"]);
  assert.equal(await handleEvent(bought, store, async () => [sub("pro")], now), "unchanged");
  // Found by customer id when the event carries no user id.
  assert.equal(await handleEvent(ev("customer.subscription.deleted", { customer: "cus_1" }), store, async () => [sub("pro", "canceled")], now), "updated");
  assert.equal(row.plan, "canceled");
  // A late "created" event must not bring the plan back.
  await handleEvent(bought, store, async () => [sub("pro", "canceled")], now);
  assert.equal(row.plan, "canceled");
});

test("webhook: per file needs a completed payment and never replaces a subscription", async () => {
  const pay = (payment_status: string) => ev("checkout.session.completed", { mode: "payment", payment_status, customer: "cus_1", metadata: { user_id: USER, plan: "file" } });
  const a = memory();
  assert.equal(await handleEvent(pay("unpaid"), a.store, async () => [], now), "ignored");
  assert.equal(a.row.plan, "trial");
  assert.equal(await handleEvent(pay("paid"), a.store, async () => [], now), "updated");
  assert.equal(a.row.plan, "file");
  const b = memory({ plan: "operator", stripe_customer_id: "cus_1" });
  assert.equal(await handleEvent(pay("paid"), b.store, async () => [sub("operator")], now), "unchanged");
  assert.equal(b.row.plan, "operator");
});

test("webhook: strangers, other customers and unrelated events change nothing", async () => {
  const { row, store } = memory({ plan: "pro", stripe_customer_id: "cus_1" });
  const before = { ...row };
  assert.equal(await handleEvent(ev("invoice.paid", { customer: "cus_1" }), store, async () => [], now), "ignored");
  assert.equal(await handleEvent(ev("customer.subscription.updated", { customer: "cus_9" }), store, async () => [sub("operator")], now), "ignored");
  assert.equal(await handleEvent(ev("customer.subscription.deleted", { customer: "cus_2", metadata: { user_id: USER } }), store, async c => (c === "cus_1" ? [sub("pro")] : [sub("starter", "canceled")]), now), "ignored");
  assert.deepEqual(row, before);
});

test("choosing a plan mid-trial keeps every feature until the trial ends", () => {
  assert.deepEqual(accessFor({ plan: "starter", trial_ends_at: future }, { now, billing: true }).features, ALL_FEATURES);
  assert.ok(accessFor({ plan: "starter", trial_ends_at: past }, { now, billing: true }).features.length < ALL_FEATURES.length);
  assert.equal(accessFor({ plan: "canceled", trial_ends_at: future }, { now, billing: true }).features.length, 0);
});
