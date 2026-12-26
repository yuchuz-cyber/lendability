import { NextResponse } from "next/server";
import { voiceGate, reserveVoice } from "../limits";
import { speakableText, voiceId, DEFAULT_TTS_MODEL } from "@/lib/voice";
import { scrubForAI } from "@/lib/ticketscrub";
import { readJson, BODY_LIMITS, TOO_LARGE } from "@/lib/body";

// Text to speech for one advisor answer. Returns MP3; nothing is stored.
export async function POST(req: Request) {
  const g = await voiceGate(req);
  if (!g.ok) return g.res;
  const vid = voiceId();
  if (!vid) return NextResponse.json({ error: "Voice is not configured" }, { status: 503 });
  const parsed = await readJson(req, BODY_LIMITS.speak);
  if (!parsed.ok && parsed.status === 413) return NextResponse.json({ error: TOO_LARGE }, { status: 413 });
  const body = (parsed.ok && parsed.data && typeof parsed.data === "object" ? parsed.data : {}) as Record<string, any>;
  const text = speakableText(typeof body.text === "string" ? scrubForAI(body.text) : body.text);
  if (!text) return NextResponse.json({ error: "Nothing to read" }, { status: 400 });

  const capped = await reserveVoice(g, { kind: "speak", chars: text.length });
  if (capped) return capped;
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${vid}?output_format=mp3_44100_64`, {
    method: "POST",
    headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY!, "content-type": "application/json", accept: "audio/mpeg" },
    body: JSON.stringify({ text, model_id: process.env.ELEVENLABS_TTS_MODEL || DEFAULT_TTS_MODEL })
  });
  if (!r.ok) await g.supabase.from("activity_log").insert({ user_id: g.userId, action: "voice_call_failed", meta: { kind: "speak", status: r.status } });
  if (!r.ok || !r.body) return NextResponse.json({ error: "Voice unavailable" }, { status: 502 });
  return new Response(r.body, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
}
