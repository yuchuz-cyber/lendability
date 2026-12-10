// Stripe Checkout, billing portal and webhook logic. Plain HTTPS calls, no SDK.
//
// OFF until BILLING_ENABLED=true and the three server secrets are set (see
// docs/billing.md). Outside production only test-mode keys are accepted, so a
// live key pasted into staging by mistake can never charge anyone.

import { createHmac, timingSafeEqual } from "node:crypto";
import { billingEnabled, type Plan } from "./entitlements.ts";

type Env = Record<string, string | undefined>;
export type PaidPlan = "starter" | "pro" | "operator" | "file";
export const PAID_PLANS: PaidPlan[] = ["starter", "pro", "operator", "file"];

// Pinned so a Stripe account upgrade can't change response shapes under us.
const STRIPE_VERSION = "2024-06-20";

export function isPaidPlan(v: unknown): v is PaidPlan {
  return typeof v === "string" && (PAID_PLANS as string[]).includes(v);
}

// Prices are found by lookup key (what to sell today) and mapped back by
// metadata.plan (which stays on an old price after a price change).
export const lookupKey = (plan: PaidPlan) => `lendability_${plan}`;

export function stripeKey(env: Env = process.env): string | null {
  const key = (env.STRIPE_SECRET_KEY || "").trim();
  if (/^(sk|rk)_test_\w+$/.test(key)) return env.NEXT_PUBLIC_APP_ENV === "production" ? null : key;
  if (/^(sk|rk)_live_\w+$/.test(key)) return env.NEXT_PUBLIC_APP_ENV === "production" ? key : null;
  return null;
}

// Checkout stays closed unless the webhook can also record the purchase;
// otherwise someone could pay and not get their plan.
export function billingReady(env: Env = process.env): boolean {
  return billingEnabled(env) && Boolean(stripeKey(env) && env.STRIPE_WEBHOOK_SECRET && env.SUPABASE_SERVICE_ROLE_KEY);
}

export type Subscription = {
  id: string;
  status: string;
  created: number;
  current_period_end?: number;
  cancel_at_period_end?: boolean;
  items: { data: { price: { lookup_key?: string | null; metadata?: Record<string, string> } }[] };
};

export async function stripe<T>(method: "GET" | "POST", path: string, params: [string, string][] = [], fetcher: typeof fetch = fetch): Promise<T> {
  const key = stripeKey();
  if (!key) throw new Error("Stripe is not configured");
  const body = new URLSearchParams(params).toString();
  const r = await fetcher(`https://api.stripe.com/v1/${path}${method === "GET" && body ? `?${body}` : ""}`, {
    method,
    headers: { authorization: `Bearer ${key}`, "stripe-version": STRIPE_VERSION, "content-type": "application/x-www-form-urlencoded" },
    body: method === "POST" ? body : undefined,
    cache: "no-store"
  });
  // Stripe error bodies can echo customer details, so only the status is kept.
  if (!r.ok) throw new Error(`Stripe ${method} ${path.split("/")[0]} failed with ${r.status}`);
  return r.json() as Promise<T>;
}

export async function customerSubscriptions(customer: string, fetcher: typeof fetch = fetch): Promise<Subscription[]> {
  const r = await stripe<{ data: Subscription[] }>("GET", "subscriptions", [["customer", customer], ["status", "all"], ["limit", "100"]], fetcher);
  return r.data;
}

// past_due keeps access while Stripe retries the card.
const LIVE = ["active", "trialing", "past_due"];

export function liveSubscription(subs: Subscription[]): Subscription | null {
  return subs.filter(s => LIVE.includes(s.status)).sort((a, b) => b.created - a.created)[0] ?? null;
}

export function planOf(sub: Subscription): PaidPlan | null {
  const price = sub.items.data[0]?.price;
  const p = price?.metadata?.plan ?? price?.lookup_key?.replace(/^lendability_/, "");
  return isPaidPlan(p) && p !== "file" ? p : null;
}

// What profiles.plan should be, given everything Stripe says right now.
// null means leave it alone (nothing to record, or a price we don't recognize).
export function nextPlan(current: string, trialEndsAt: string | null, subs: Subscription[], now = new Date()): Plan | null {
  const live = liveSubscription(subs);
  if (live) return planOf(live);
  if (current === "file" || current === "trial") return null;
  if (!subs.some(s => ["canceled", "unpaid", "incomplete_expired", "paused"].includes(s.status))) return null;
  return trialEndsAt && Date.parse(trialEndsAt) > now.getTime() ? "trial" : "canceled";
}

// One free trial per person: checking out mid-trial keeps the days left and
// charges when they end. Stripe needs trial_end at least 48 hours away, so a
// trial about to end is rounded up, never cut short.
export function trialEndFor(trialEndsAt: string | null | undefined, now = new Date()): number | null {
  const ends = trialEndsAt ? Date.parse(trialEndsAt) : NaN;
  if (!Number.isFinite(ends) || ends <= now.getTime()) return null;
  return Math.floor(Math.max(ends, now.getTime() + 49 * 36e5) / 1000);
}

export function checkoutParams(o: {
  plan: PaidPlan; priceId: string; userId: string; email: string;
  customer?: string | null; trialEndsAt?: string | null; origin: string; now?: Date;
}): [string, string][] {
  const sub = o.plan !== "file";
  const p: [string, string][] = [
    ["mode", sub ? "subscription" : "payment"],
    ["line_items[0][price]", o.priceId],
    ["line_items[0][quantity]", "1"],
    ["client_reference_id", o.userId],
    ["metadata[user_id]", o.userId],
    ["metadata[plan]", o.plan],
    ["success_url", `${o.origin}/app/account?billing=success`],
    ["cancel_url", `${o.origin}/app/account?billing=canceled`],
    o.customer ? ["customer", o.customer] : ["customer_email", o.email]
  ];
  if (sub) {
    p.push(["subscription_data[metadata][user_id]", o.userId]);
    const end = trialEndFor(o.trialEndsAt, o.now);
    if (end) p.push(["subscription_data[trial_end]", String(end)]);
  } else if (!o.customer) p.push(["customer_creation", "always"]);
  return p;
}

// Stripe-Signature: t=<unix>,v1=<hmac>[,v1=<hmac>]. Rejects anything older than five minutes.
export function verifySignature(payload: string, header: string | null, secret: string, nowMs = Date.now()): boolean {
  if (!header || !secret) return false;
  const parts = header.split(",").map(s => s.trim().split("="));
  const t = parts.find(([k]) => k === "t")?.[1] ?? "";
  if (!/^\d+$/.test(t) || Math.abs(nowMs / 1000 - Number(t)) > 300) return false;
  const want = createHmac("sha256", secret).update(`${t}.${payload}`).digest();
  return parts.some(([k, v]) => {
    if (k !== "v1" || !/^[0-9a-f]{64}$/.test(v ?? "")) return false;
    return timingSafeEqual(Buffer.from(v, "hex"), want);
  });
}

export type StripeEvent = { type: string; data: { object: Record<string, unknown> } };
export type BillingProfile = { id: string; plan: string; trial_ends_at: string | null; stripe_customer_id: string | null };
export type BillingStore = {
  byId(id: string): Promise<BillingProfile | null>;
  byCustomer(customer: string): Promise<BillingProfile | null>;
  save(id: string, change: { plan?: Plan; stripe_customer_id?: string }): Promise<void>;
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// Events only say "look again": the plan always comes from Stripe's current
// list of subscriptions, so late, repeated or out-of-order events are harmless.
export async function handleEvent(event: StripeEvent, store: BillingStore, subsFor: (customer: string) => Promise<Subscription[]>, now = new Date()): Promise<"updated" | "unchanged" | "ignored"> {
  const checkout = event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded";
  if (!checkout && !/^customer\.subscription\.(created|updated|deleted|paused|resumed)$/.test(event.type)) return "ignored";
  const o = event.data.object;
  const customer = typeof o.customer === "string" ? o.customer : null;
  if (!customer) return "ignored";
  const userId = (o.metadata as Record<string, string> | undefined)?.user_id ?? "";
  const profile = UUID.test(userId) ? await store.byId(userId) : await store.byCustomer(customer);
  if (!profile) return "ignored";
  // An event for some other customer record must not overwrite the one on file.
  if (profile.stripe_customer_id && profile.stripe_customer_id !== customer) {
    const onFile = await subsFor(profile.stripe_customer_id);
    if (liveSubscription(onFile)) return "ignored";
  }

  const subs = await subsFor(customer);
  let plan = nextPlan(profile.plan, profile.trial_ends_at, subs, now);
  if (checkout && o.mode === "payment") {
    if (o.payment_status !== "paid" || (o.metadata as Record<string, string>)?.plan !== "file") return "ignored";
    if (!liveSubscription(subs)) plan = "file";
  }
  const change: { plan?: Plan; stripe_customer_id?: string } = {};
  if (plan && plan !== profile.plan) change.plan = plan;
  if (profile.stripe_customer_id !== customer) change.stripe_customer_id = customer;
  if (!Object.keys(change).length) return "unchanged";
  await store.save(profile.id, change);
  return "updated";
}
