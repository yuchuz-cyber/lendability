import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildCsp, cspDirectives } from "../lib/csp.mjs";

const SB = "https://cjpdkkjpjeyygaldosng.supabase.co";

test("production policy allows only this site, Supabase, Google Fonts and Stripe forms", () => {
  const d = cspDirectives({ supabaseUrl: SB, appEnv: "production" });
  assert.deepEqual(d["default-src"], ["'self'"]);
  assert.deepEqual(d["connect-src"], ["'self'", SB, "wss://cjpdkkjpjeyygaldosng.supabase.co"]);
  assert.deepEqual(d["object-src"], ["'none'"]);
  assert.deepEqual(d["frame-ancestors"], ["'none'"]);
  assert.deepEqual(d["frame-src"], ["'none'"]);
  assert.deepEqual(d["base-uri"], ["'self'"]);
  const all = Object.values(d).flat().join(" ");
  assert.ok(!all.includes("vercel"), "no preview toolbar origins on production");
  assert.ok(!all.includes("unsafe-eval"), "no eval anywhere");
});

test("Account page billing forms can redirect to Stripe's hosted pages", () => {
  const d = cspDirectives({ supabaseUrl: SB, appEnv: "production" });
  assert.ok(d["form-action"].includes("https://checkout.stripe.com"));
  assert.ok(d["form-action"].includes("https://billing.stripe.com"));
  const page = readFileSync(new URL("../app/app/account/page.tsx", import.meta.url), "utf8");
  for (const m of page.matchAll(/action="([^"]+)"/g)) assert.ok(m[1].startsWith("/"), `form posts to this site: ${m[1]}`);
});

test("credit report redaction keeps working: blob workers and images allowed", () => {
  const d = cspDirectives({ supabaseUrl: SB, appEnv: "production" });
  assert.ok(d["worker-src"].includes("blob:"));
  assert.ok(d["img-src"].includes("blob:") && d["img-src"].includes("data:"));
  assert.ok(d["media-src"].includes("blob:"), "voice advisor plays MP3 blobs");
});

test("staging allows Vercel's preview toolbar; a missing or bad Supabase URL adds nothing", () => {
  assert.ok(cspDirectives({ appEnv: "staging" })["script-src"].includes("https://vercel.live"));
  assert.deepEqual(cspDirectives({ appEnv: "production" })["connect-src"], ["'self'"]);
  assert.deepEqual(cspDirectives({ supabaseUrl: "not a url", appEnv: "production" })["connect-src"], ["'self'"]);
});

test("header string is well formed and served on every route", () => {
  const s = buildCsp({ supabaseUrl: SB, appEnv: "production" });
  assert.match(s, /^default-src 'self'; /);
  assert.ok(s.endsWith("upgrade-insecure-requests"));
  assert.ok(!s.includes(";;"));
  const cfg = readFileSync(new URL("../next.config.mjs", import.meta.url), "utf8");
  assert.match(cfg, /Content-Security-Policy/);
  assert.match(cfg, /source: "\/\(\.\*\)"/);
});
