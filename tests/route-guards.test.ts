import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { crossSite, trapped } from "../lib/origin.ts";

const URL_ = "https://lendability.app/api/advisor";
const h = (o: Record<string, string>) => new Headers(o);

test("same-origin browser requests pass", () => {
  assert.equal(crossSite(h({ origin: "https://lendability.app", "sec-fetch-site": "same-origin" }), URL_), false);
  assert.equal(crossSite(h({ origin: "https://lendability.app" }), URL_), false);
  assert.equal(crossSite(h({ "sec-fetch-site": "same-origin" }), URL_), false);
});

test("requests with no browser headers fall through to the route's own checks", () => {
  assert.equal(crossSite(h({}), URL_), false);
});

test("cross-site, sibling-site and opaque origins are refused", () => {
  assert.equal(crossSite(h({ origin: "https://evil.example" }), URL_), true);
  assert.equal(crossSite(h({ origin: "https://staging.lendability.app" }), URL_), true);
  assert.equal(crossSite(h({ origin: "http://lendability.app" }), URL_), true);
  assert.equal(crossSite(h({ origin: "null" }), URL_), true);
  assert.equal(crossSite(h({ "sec-fetch-site": "cross-site" }), URL_), true);
  assert.equal(crossSite(h({ "sec-fetch-site": "same-site", origin: "https://lendability.app" }), URL_), true);
});

test("spam trap trips only when the hidden field has text", () => {
  assert.equal(trapped({ email: "a@example.com" }), false);
  assert.equal(trapped({ email: "a@example.com", website: "" }), false);
  assert.equal(trapped({ email: "a@example.com", website: "  " }), false);
  assert.equal(trapped({ email: "a@example.com", website: "http://spam.example" }), true);
  assert.equal(trapped(null), false);
  assert.equal(trapped("x"), false);
});

// Static guard: every API route must refuse cross-site browser calls, or (the
// Stripe webhook) verify a signature. A new route without one fails this test.
const api = join(import.meta.dirname, "..", "app", "api");
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => {
  const p = join(d, f);
  return statSync(p).isDirectory() ? walk(p) : f === "route.ts" ? [p] : [];
});
const routes = walk(api);

test("every API route is guarded", () => {
  assert.ok(routes.length >= 9, `found ${routes.length} routes`);
  const unguarded = routes.filter((p) => !/crossSite\(|voiceGate\(req\)|billingGate\(req\)|verifySignature\(/.test(readFileSync(p, "utf8")));
  assert.deepEqual(unguarded.map((p) => relative(api, p)), []);
});

// Route handlers outside app/api (sign-in callback, sign-out) are covered too:
// any handler that changes state (POST, PUT, PATCH, DELETE) must check the origin.
const appDir = join(import.meta.dirname, "..", "app");
const allRoutes = walk(appDir).filter((p) => !p.startsWith(api));

test("state-changing route handlers outside app/api are guarded", () => {
  assert.ok(allRoutes.some((p) => p.endsWith(join("auth", "signout", "route.ts"))), "sign-out route found");
  const writes = allRoutes.filter((p) => /export\s+(async\s+)?function\s+(POST|PUT|PATCH|DELETE)\b/.test(readFileSync(p, "utf8")));
  assert.ok(writes.length >= 1, `found ${writes.length} state-changing handlers`);
  const unguarded = writes.filter((p) => !/crossSite\(/.test(readFileSync(p, "utf8")));
  assert.deepEqual(unguarded.map((p) => relative(appDir, p)), []);
});

test("shared gates check the origin", () => {
  assert.match(readFileSync(join(api, "voice", "limits.ts"), "utf8"), /crossSite\(req\.headers, req\.url\)/);
  assert.match(readFileSync(join(api, "billing", "gate.ts"), "utf8"), /from !== origin/);
});

test("public forms that store data honour the spam trap", () => {
  for (const r of ["waitlist", "support"]) assert.match(readFileSync(join(api, r, "route.ts"), "utf8"), /trapped\(b\)/, r);
});
