import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseConfigured } from "@/lib/config";
import { crossSite, trapped } from "@/lib/origin";

const TOPICS = ["account", "billing", "cancel", "credit_report", "privacy", "bug", "other"];
// Strip anything that looks like an SSN or a long account number before storing a ticket.
const scrub = (s: string) => s.replace(/\b\d{3}[-\s]?\d{2}[-\s]?\d{4}\b/g, "[removed]").replace(/\b(?:\d[-\s]?){8,19}\b/g, "[removed]");

export async function POST(req: Request) {
  if (crossSite(req.headers, req.url)) return NextResponse.json({ error: "Bad request" }, { status: 403 });
  if (!supabaseConfigured) return NextResponse.json({ error: "Email support@lendability.app for now." }, { status: 503 });
  const b = await req.json().catch(() => ({}));
  if (trapped(b)) return NextResponse.json({ ok: true });
  const email = String(b.email || "").trim().toLowerCase();
  const message = scrub(String(b.message || "").trim()).slice(0, 5000);
  const topic = TOPICS.includes(b.topic) ? b.topic : "other";
  if (!/^\S+@\S+\.\S+$/.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  if (message.length < 5) return NextResponse.json({ error: "Tell us a little more." }, { status: 400 });
  const supabase = await createClient();
  const user = (await supabase.auth.getUser()).data.user;
  const { error } = await supabase.from("support_tickets").insert({ email, topic, message, user_id: user?.id ?? null });
  if (error) return NextResponse.json({ error: "That didn't send. Email support@lendability.app instead." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
