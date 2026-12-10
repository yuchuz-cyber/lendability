import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { billingReady } from "@/lib/billing";

// Both billing routes are plain form posts from the Account page.
export const back = (origin: string, code: string) => NextResponse.redirect(new URL(`/app/account?billing=${code}`, origin), 303);

export async function billingGate(req: Request) {
  const origin = new URL(req.url).origin;
  if (!billingReady()) return { ok: false as const, res: NextResponse.json({ error: "Paid plans are not open yet" }, { status: 503 }) };
  const from = req.headers.get("origin");
  if (from && from !== origin) return { ok: false as const, res: NextResponse.json({ error: "Bad request" }, { status: 403 }) };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false as const, res: NextResponse.redirect(new URL("/login?next=/app/account", origin), 303) };
  const { data: profile, error } = await supabase.from("profiles").select("trial_ends_at, stripe_customer_id").eq("id", user.id).maybeSingle();
  if (error || !profile) return { ok: false as const, res: back(origin, "error") };
  return { ok: true as const, origin, user, profile };
}
