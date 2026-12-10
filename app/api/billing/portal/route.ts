import { NextResponse } from "next/server";
import { stripe } from "@/lib/billing";
import { back, billingGate } from "../gate";

export async function POST(req: Request) {
  const g = await billingGate(req);
  if (!g.ok) return g.res;
  if (!g.profile.stripe_customer_id) return back(g.origin, "error");
  try {
    const s = await stripe<{ url: string }>("POST", "billing_portal/sessions", [["customer", g.profile.stripe_customer_id], ["return_url", `${g.origin}/app/account`]]);
    return NextResponse.redirect(s.url, 303);
  } catch (e) {
    console.error("billing portal:", (e as Error).message);
    return back(g.origin, "error");
  }
}
