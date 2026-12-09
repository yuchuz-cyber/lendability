import { test } from "node:test";
import assert from "node:assert/strict";
import { voiceEnabled, voiceId, speakableText, audioTypeOk, cleanTranscript, MAX_SPEAK_CHARS } from "../lib/voice.ts";

test("voice stays off unless the flag and the key are both set", () => {
  assert.equal(voiceEnabled({}), false);
  assert.equal(voiceEnabled({ VOICE_ENABLED: "true" }), false);
  assert.equal(voiceEnabled({ ELEVENLABS_API_KEY: "k" }), false);
  assert.equal(voiceEnabled({ VOICE_ENABLED: "false", ELEVENLABS_API_KEY: "k" }), false);
  assert.equal(voiceEnabled({ VOICE_ENABLED: "true", ELEVENLABS_API_KEY: "k" }), true);
  assert.equal(voiceEnabled({ VOICE_ENABLED: "1", ELEVENLABS_API_KEY: "k" }), true);
});

test("voice ID must look like an ElevenLabs voice ID", () => {
  assert.equal(voiceId({}), null);
  assert.equal(voiceId({ ELEVENLABS_VOICE_ID: "../../v1/user" }), null);
  assert.equal(voiceId({ ELEVENLABS_VOICE_ID: " AbCdEfGhIjKlMnOpQrSt " }), "AbCdEfGhIjKlMnOpQrSt");
});

test("speakable text drops markdown, links and anything shaped like personal numbers", () => {
  const s = speakableText("## Next step\n- Send the **bank statements** ([guide](https://x.y/z?a=1))\n- SSN 123-45-6789, account 4111 1111 1111 1111, born 04/12/1980");
  assert.ok(!/[#*\[\]]/.test(s), s);
  assert.ok(!s.includes("http"), s);
  assert.ok(!/123-45-6789|4111|1980/.test(s), s);
  assert.ok(s.includes("Send the bank statements (guide)"), s);
});

test("speakable text keeps loan numbers that are not personal", () => {
  const s = speakableText("At 75% LTC on a $240,000 purchase, plan on 6 months of reserves.");
  assert.equal(s, "At 75% LTC on a $240,000 purchase, plan on 6 months of reserves.");
});

test("long answers are cut at a sentence end", () => {
  const s = speakableText("This is a sentence. ".repeat(200));
  assert.ok(s.length <= MAX_SPEAK_CHARS);
  assert.ok(s.endsWith("."));
  assert.equal(speakableText("   "), "");
});

test("only audio uploads are accepted", () => {
  assert.equal(audioTypeOk("audio/webm;codecs=opus"), true);
  assert.equal(audioTypeOk("audio/mp4"), true);
  assert.equal(audioTypeOk("application/pdf"), false);
  assert.equal(audioTypeOk(undefined), false);
});

test("transcripts are scrubbed and capped like typed questions", () => {
  assert.equal(cleanTranscript("my  social is 123 45 6789\nand"), "my social is [ssn] and");
  assert.equal(cleanTranscript("x".repeat(5000)).length, 2000);
});
