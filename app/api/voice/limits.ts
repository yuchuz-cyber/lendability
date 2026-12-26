import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { accessFor, can } from "@/lib/entitlements";
import { voiceEnabled, VOICE_DAILY_LIMIT } from "@/lib/voice";
import { crossSite } from "@/lib/origin";
import { reserveCall } from "@/lib/usage";

type Gate = { ok: true; supabase: Awaited<ReturnType<typeof createClient>>; userId: string } | { ok: false; res: NextResponse };

// Counts one voice call before the caller makes it (see lib/usage.ts).
export async function reserveVoice(g: { supabase: Awaited<ReturnType<typeof createClient>>; userId: string }, meta: { kind: string } & Record<string, unknown>): Promise<NextResponse | null> {
  const slot = await reserveCall(g.supabase, g.userId, "voice_call", VOICE_DAILY_LIMIT, meta);
  return slot.ok ? null : NextResponse.json({ error: slot.status === 429 ? "Daily limit reached" : "Voice unavailable" }, { status: slot.status });
}

// Same checks as the text advisor: feature on, signed in, plan includes the
// advisor, and under the daily cap. Voice calls are counted separately; the
// route reserves its call with reserveVoice right before calling ElevenLabs.
export async function voiceGate(req: Request): Promise<Gate> {
  if (crossSite(req.headers, req.url)) return { ok: false, res: NextResponse.json({ error: "Bad request" }, { status: 403 }) };
  if (!voiceEnabled()) return { ok: false, res: NextResponse.json({ error: "Voice is not turned on" }, { status: 503 }) };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { ok: false, res: NextResponse.json({ error: "Sign in first" }, { status: 401 }) };
  const { data: profile } = await supabase.from("profiles").select("plan, trial_ends_at").eq("id", user.id).maybeSingle();
  if (!can(accessFor(profile), "advisor")) return { ok: false, res: NextResponse.json({ error: "Your plan does not include the advisor" }, { status: 402 }) };
  const since = new Date(Date.now() - 864e5).toISOString();
  const { count } = await supabase.from("activity_log").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("action", "voice_call").gte("created_at", since);
  if ((count ?? 0) >= VOICE_DAILY_LIMIT) return { ok: false, res: NextResponse.json({ error: "Daily limit reached" }, { status: 429 }) };
  return { ok: true, supabase, userId: user.id };
}
