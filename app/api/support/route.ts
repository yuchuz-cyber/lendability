import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseConfigured } from "@/lib/config";
import { crossSite, trapped, THROTTLED } from "@/lib/origin";
import { scrubTicket } from "@/lib/ticketscrub";
import { readJson, BODY_LIMITS, TOO_LARGE } from "@/lib/body";

const TOPICS = ["account", "billing", "cancel", "credit_report", "privacy", "bug", "other"];

export async function POST(req: Request) {
  if (crossSite(req.headers, req.url)) return NextResponse.json({ error: "Bad request" }, { status: 403 });
  if (!supabaseConfigured) return NextResponse.json({ error: "Email support@lendability.app for now." }, { status: 503 });
  const parsed = await readJson(req, BODY_LIMITS.support);
  if (!parsed.ok && parsed.status === 413) return NextResponse.json({ error: TOO_LARGE }, { status: 413 });
  const b = (parsed.ok && parsed.data && typeof parsed.data === "object" ? parsed.data : {}) as Record<string, any>;
  if (trapped(b)) return NextResponse.json({ ok: true });
  const email = String(b.email || "").trim().toLowerCase();
  // Strip anything shaped like an SSN, a date of birth or an account number before storing a ticket.
  const message = scrubTicket(String(b.message || "").trim()).slice(0, 5000);
  const topic = TOPICS.includes(b.topic) ? b.topic : "other";
  if (!/^\S+@\S+\.\S+$/.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  if (message.length < 5) return NextResponse.json({ error: "Tell us a little more." }, { status: 400 });
  const supabase = await createClient();
  const user = (await supabase.auth.getUser()).data.user;
  const { error } = await supabase.from("support_tickets").insert({ email, topic, message, user_id: user?.id ?? null });
  if (error?.code === THROTTLED) return NextResponse.json({ error: "We've received several messages from you in the last hour. We'll reply soon; try again later if it's new." }, { status: 429 });
  if (error) return NextResponse.json({ error: "That didn't send. Email support@lendability.app instead." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
