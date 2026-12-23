import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { safeNext } from "../lib/safe-next.ts";

const CB = ["/app", "/update-password"];

test("paths on this site pass through, with query and hash", () => {
  assert.equal(safeNext("/app", "/app", CB), "/app");
  assert.equal(safeNext("/app/lenders?state=TX#top", "/app", CB), "/app/lenders?state=TX#top");
  assert.equal(safeNext("/update-password", "/app", CB), "/update-password");
});

test("missing or empty values fall back", () => {
  assert.equal(safeNext(null), "/app");
  assert.equal(safeNext(undefined), "/app");
  assert.equal(safeNext(""), "/app");
});

test("other sites are refused, including the backslash and tab tricks", () => {
  for (const bad of [
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "/\\/evil.example",
    "/\t/evil.example",
    "/\n/evil.example",
    "\\\\evil.example",
    "javascript:alert(1)",
    "evil.example",
    "/app\\..\\..\\evil"
  ]) {
    assert.equal(safeNext(bad, "/app", CB), "/app", JSON.stringify(bad));
  }
});

test("only the allowed areas are accepted", () => {
  assert.equal(safeNext("/terms", "/app", CB), "/app");
  assert.equal(safeNext("/application", "/app", CB), "/app");
  assert.equal(safeNext("/app/../terms", "/app", CB), "/app");
  assert.equal(safeNext("/terms"), "/terms");
});

test("whatever survives resolves to this site", () => {
  for (const raw of ["/app", "/app/x?y=1", "/%2F%2Fevil.example", "/app/%5Cevil.example"]) {
    const out = safeNext(raw, "/app", CB);
    assert.equal(new URL(out, "https://lendability.app").origin, "https://lendability.app", raw);
  }
});

test("the sign-in callback and the sign-in form both use safeNext", () => {
  const cb = readFileSync(new URL("../app/auth/callback/route.ts", import.meta.url), "utf8");
  const form = readFileSync(new URL("../components/AuthForm.tsx", import.meta.url), "utf8");
  assert.match(cb, /safeNext\(url\.searchParams\.get\("next"\)/);
  assert.match(form, /safeNext\(params\.get\("next"\)/);
  assert.doesNotMatch(cb, /startsWith\("\/"\)/);
});
