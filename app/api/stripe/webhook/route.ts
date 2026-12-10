import { NextResponse } from "next/server";
import { billingReady, customerSubscriptions, handleEvent, verifySignature, type BillingProfile, type BillingStore, type StripeEvent } from "@/lib/billing";
import { createAdminClient } from "@/lib/supabase/admin";

const FIELDS = "id, plan, trial_ends_at, stripe_customer_id";

function store(): BillingStore {
  const db = createAdminClient();
  const one = async (col: "id" | "stripe_customer_id", v: string) => {
    const { data, error } = await db.from("profiles").select(FIELDS).eq(col, v).maybeSingle();
    if (error) throw new Error(`profile lookup failed: ${error.code}`);
    return data as BillingProfile | null;
  };
  return {
    byId: id => one("id", id),
    byCustomer: c => one("stripe_customer_id", c),
    async save(id, change) {
      const { error } = await db.from("profiles").update(change).eq("id", id);
      if (error) throw new Error(`profile update failed: ${error.code}`);
      if (change.plan) await db.from("activity_log").insert({ user_id: id, action: "plan_change", meta: { plan: change.plan } });
    }
  };
}

export async function POST(req: Request) {
  if (!billingReady()) return NextResponse.json({ error: "Billing is not turned on" }, { status: 503 });
  const payload = await req.text();
  if (!verifySignature(payload, req.headers.get("stripe-signature"), process.env.STRIPE_WEBHOOK_SECRET!)) return NextResponse.json({ error: "Bad signature" }, { status: 400 });
  try {
    const result = await handleEvent(JSON.parse(payload) as StripeEvent, store(), customerSubscriptions);
    return NextResponse.json({ result });
  } catch (e) {
    // A 500 makes Stripe retry for up to three days.
    console.error("stripe webhook:", (e as Error).message);
    return NextResponse.json({ error: "Try again" }, { status: 500 });
  }
}
