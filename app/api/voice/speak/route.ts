import { NextResponse } from "next/server";
import { voiceGate } from "../limits";
import { speakableText, voiceId, DEFAULT_TTS_MODEL } from "@/lib/voice";
import { scrubForAI } from "@/lib/ticketscrub";

// Text to speech for one advisor answer. Returns MP3; nothing is stored.
export async function POST(req: Request) {
  const g = await voiceGate(req);
  if (!g.ok) return g.res;
  const vid = voiceId();
  if (!vid) return NextResponse.json({ error: "Voice is not configured" }, { status: 503 });
  const body = await req.json().catch(() => ({}));
  const text = speakableText(typeof body.text === "string" ? scrubForAI(body.text) : body.text);
  if (!text) return NextResponse.json({ error: "Nothing to read" }, { status: 400 });

  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${vid}?output_format=mp3_44100_64`, {
    method: "POST",
    headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY!, "content-type": "application/json", accept: "audio/mpeg" },
    body: JSON.stringify({ text, model_id: process.env.ELEVENLABS_TTS_MODEL || DEFAULT_TTS_MODEL })
  });
  await g.supabase.from("activity_log").insert({ user_id: g.userId, action: "voice_call", meta: { kind: "speak", chars: text.length, ok: r.ok } });
  if (!r.ok || !r.body) return NextResponse.json({ error: "Voice unavailable" }, { status: 502 });
  return new Response(r.body, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
}
