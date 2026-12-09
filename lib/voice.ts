// Voice advisor (ElevenLabs): the investor can listen to advisor answers and
// speak a question instead of typing. A stop button ends playback or recording.
//
// OFF until both VOICE_ENABLED=true and ELEVENLABS_API_KEY are set in Vercel.
// Turning it on sends advisor answer text and the investor's recorded question
// to ElevenLabs, so the privacy policy's service-provider list must name
// ElevenLabs first (counsel review). Audio is never stored by Lendability.

import { scrubPII } from "./errorlog.ts";

export const VOICE_DAILY_LIMIT = 60;            // speak + transcribe calls per person per day
export const MAX_SPEAK_CHARS = 1500;            // about 90 seconds of speech
export const MAX_AUDIO_BYTES = 4 * 1024 * 1024; // about 60 seconds of compressed audio
export const MAX_RECORD_SECONDS = 45;
export const DEFAULT_TTS_MODEL = "eleven_flash_v2_5";
export const DEFAULT_STT_MODEL = "scribe_v1";
export const AUDIO_TYPES = ["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/wav", "audio/x-wav", "audio/aac"];

type Env = Record<string, string | undefined>;

export function voiceEnabled(env: Env = process.env): boolean {
  const flag = (env.VOICE_ENABLED || "").trim().toLowerCase();
  return (flag === "true" || flag === "1") && Boolean(env.ELEVENLABS_API_KEY);
}

// A published ElevenLabs voice ID is 20 letters and digits. Anything else is ignored.
export function voiceId(env: Env = process.env): string | null {
  const v = (env.ELEVENLABS_VOICE_ID || "").trim();
  return /^[A-Za-z0-9]{20}$/.test(v) ? v : null;
}

// Turn an advisor answer into text worth hearing: no markdown symbols, no URLs,
// nothing shaped like an SSN, account number or date of birth, and a hard cap.
export function speakableText(input: unknown): string {
  let s = String(input ?? "");
  s = s.replace(/```[\s\S]*?```/g, " ");
  s = s.replace(/\[([^\]]+)\]\((?:[^)]+)\)/g, "$1");
  s = s.replace(/https?:\/\/\S+/g, "");
  s = s.replace(/^\s{0,3}#{1,6}\s+/gm, "");
  s = s.replace(/^\s*[-*+]\s+/gm, "");
  s = s.replace(/[*_`~>|]/g, "");
  s = scrubPII(s).replace(/\[(ssn|number|date|email)\]/g, "");
  s = s.replace(/[ \t]+([,.;:])/g, "$1").replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").replace(/\n{2,}/g, "\n").trim();
  if (s.length > MAX_SPEAK_CHARS) {
    const cut = s.slice(0, MAX_SPEAK_CHARS);
    const end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf(".\n"));
    s = (end > MAX_SPEAK_CHARS * 0.5 ? cut.slice(0, end + 1) : cut).trim();
  }
  return s;
}

export function audioTypeOk(type: unknown): boolean {
  if (typeof type !== "string") return false;
  const base = type.split(";")[0].trim().toLowerCase();
  return AUDIO_TYPES.includes(base);
}

// A transcript becomes the typed question, so it gets the same caps and scrubbing.
export function cleanTranscript(input: unknown): string {
  return scrubPII(String(input ?? "")).replace(/\s+/g, " ").trim().slice(0, 2000);
}
