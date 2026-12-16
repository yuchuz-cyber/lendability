import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseConfigured } from "@/lib/config";
import { crossSite, trapped, THROTTLED } from "@/lib/origin";

export async function POST(req: Request) {
  if (crossSite(req.headers, req.url)) return NextResponse.json({ error: "Bad request" }, { status: 403 });
  if (!supabaseConfigured) return NextResponse.json({ error: "The waitlist opens shortly. Please try again later." }, { status: 503 });
  const b = await req.json().catch(() => ({}));
  if (trapped(b)) return NextResponse.json({ ok: true });
  const email = String(b.email || "").trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email) || email.length > 254) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  const st = String(b.state || "").trim().toUpperCase();
  const state = /^[A-Z]{2}$/.test(st) ? st : null;
  const loan_type = ["flip", "dscr", "ground", "unsure"].includes(b.loan_type) ? b.loan_type : null;
  const supabase = await createClient();
  const { error } = await supabase.from("waitlist").insert({ email, state, loan_type });
  if (error?.code === THROTTLED) return NextResponse.json({ error: "Lots of sign-ups right now. Try again in a few minutes." }, { status: 429 });
  if (error && error.code !== "23505") return NextResponse.json({ error: "That didn't go through. Try again in a minute." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
