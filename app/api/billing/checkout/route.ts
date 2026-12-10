import { NextResponse } from "next/server";
import { checkoutParams, customerSubscriptions, isPaidPlan, liveSubscription, lookupKey, stripe } from "@/lib/billing";
import { back, billingGate } from "../gate";

export async function POST(req: Request) {
  const g = await billingGate(req);
  if (!g.ok) return g.res;
  const plan = (await req.formData().catch(() => null))?.get("plan");
  if (!isPaidPlan(plan)) return back(g.origin, "error");
  try {
    const customer: string | null = g.profile.stripe_customer_id;
    // Already subscribed: change plans in the portal, never a second subscription.
    if (customer && liveSubscription(await customerSubscriptions(customer))) return back(g.origin, "subscribed");
    const prices = await stripe<{ data: { id: string }[] }>("GET", "prices", [["lookup_keys[]", lookupKey(plan)], ["active", "true"], ["limit", "1"]]);
    if (!prices.data[0]) throw new Error(`No active Stripe price for ${lookupKey(plan)}`);
    const session = await stripe<{ url: string }>("POST", "checkout/sessions", checkoutParams({
      plan, priceId: prices.data[0].id, userId: g.user.id, email: g.user.email ?? "",
      customer, trialEndsAt: g.profile.trial_ends_at, origin: g.origin
    }));
    return NextResponse.redirect(session.url, 303);
  } catch (e) {
    console.error("billing checkout:", (e as Error).message);
    return back(g.origin, "error");
  }
}
