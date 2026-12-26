import { NextResponse } from "next/server";
import { voiceGate, reserveVoice } from "../limits";
import { audioTypeOk, cleanTranscript, MAX_AUDIO_BYTES, DEFAULT_STT_MODEL } from "@/lib/voice";

// Speech to text for one spoken question. The audio is passed to ElevenLabs
// and dropped; only the transcript comes back, and it goes into the ask box
// for the investor to check before sending.
export async function POST(req: Request) {
  const g = await voiceGate(req);
  if (!g.ok) return g.res;
  const len = Number(req.headers.get("content-length") || 0);
  if (len > MAX_AUDIO_BYTES) return NextResponse.json({ error: "Recording too long" }, { status: 413 });
  const form = await req.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof Blob) || !audio.size) return NextResponse.json({ error: "No audio" }, { status: 400 });
  if (audio.size > MAX_AUDIO_BYTES) return NextResponse.json({ error: "Recording too long" }, { status: 413 });
  if (!audioTypeOk(audio.type)) return NextResponse.json({ error: "Unsupported audio" }, { status: 415 });

  const capped = await reserveVoice(g, { kind: "transcribe", bytes: audio.size });
  if (capped) return capped;
  const out = new FormData();
  out.append("model_id", process.env.ELEVENLABS_STT_MODEL || DEFAULT_STT_MODEL);
  out.append("file", audio, "question");
  out.append("tag_audio_events", "false");
  const r = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
    method: "POST",
    headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY! },
    body: out
  });
  if (!r.ok) await g.supabase.from("activity_log").insert({ user_id: g.userId, action: "voice_call_failed", meta: { kind: "transcribe", status: r.status } });
  if (!r.ok) return NextResponse.json({ error: "Voice unavailable" }, { status: 502 });
  const j = await r.json().catch(() => ({}));
  return NextResponse.json({ text: cleanTranscript(j.text) });
}
