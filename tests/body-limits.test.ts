import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { readJson, BODY_LIMITS } from "../lib/body.ts";

const U = "https://lendability.app/api/waitlist";
const post = (body: BodyInit | null, headers: Record<string, string> = {}) =>
  new Request(U, { method: "POST", body, headers, duplex: "half" } as RequestInit);
const stream = (parts: string[]) => new ReadableStream<Uint8Array>({
  start(c) { for (const p of parts) c.enqueue(new TextEncoder().encode(p)); c.close(); }
});

test("small JSON bodies parse", async () => {
  const r = await readJson(post(JSON.stringify({ email: "a@example.com" })), 1024);
  assert.deepEqual(r, { ok: true, data: { email: "a@example.com" } });
});

test("a declared Content-Length over the cap is refused before reading", async () => {
  const r = await readJson(post("{}", { "content-length": "999999" }), 1024);
  assert.deepEqual(r, { ok: false, status: 413 });
});

test("a malformed Content-Length is refused", async () => {
  assert.deepEqual(await readJson(post("{}", { "content-length": "12abc" }), 1024), { ok: false, status: 413 });
});

test("a streamed body with no length is cut off once it passes the cap", async () => {
  const r = await readJson(post(stream(['{"a":"', "x".repeat(800), "x".repeat(800), '"}'])), 1024);
  assert.deepEqual(r, { ok: false, status: 413 });
});

test("a streamed body under the cap still parses", async () => {
  const r = await readJson(post(stream(['{"a":', '"b"}'])), 1024);
  assert.deepEqual(r, { ok: true, data: { a: "b" } });
});

test("the cap counts bytes, not characters", async () => {
  const body = JSON.stringify({ m: "é".repeat(600) }); // ~1,209 bytes, ~609 characters
  assert.ok(body.length < 1024);
  assert.deepEqual(await readJson(post(body), 1024), { ok: false, status: 413 });
});

test("invalid JSON and empty bodies are a 400, not a crash", async () => {
  assert.deepEqual(await readJson(post("{not json"), 1024), { ok: false, status: 400 });
  assert.deepEqual(await readJson(post(null), 1024), { ok: false, status: 400 });
});

test("caps leave room for what the app really sends", () => {
  // support message is cut to 5,000 characters; 4-byte characters plus JSON escaping fit.
  assert.ok(BODY_LIMITS.support >= 5000 * 4 + 1024);
  // advisor: 8 messages x 4,000 + 12,000 prompt + 6,000 file, JSON-escaped up to 2x.
  assert.ok(BODY_LIMITS.advisor >= (8 * 4000 + 12000 + 6000) * 2 * 2);
  assert.ok(BODY_LIMITS.waitlist >= 1024);
});

// Static guard: no route under app/ may buffer a JSON body with req.json();
// they go through readJson with a cap. A new route that skips it fails here.
const appDir = join(import.meta.dirname, "..", "app");
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => {
  const p = join(d, f);
  return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
});

test("no route reads JSON without a size cap", () => {
  const files = walk(appDir);
  const raw = files.filter((p) => /\breq(uest)?\.json\(\)/.test(readFileSync(p, "utf8")));
  assert.deepEqual(raw.map((p) => relative(appDir, p)), []);
  for (const r of ["waitlist", "support", "advisor", join("voice", "speak")]) {
    assert.match(readFileSync(join(appDir, "api", r, "route.ts"), "utf8"), /readJson\(req, BODY_LIMITS\.\w+\)/, r);
  }
});
