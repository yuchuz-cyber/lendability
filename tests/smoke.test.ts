import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkHeaders, checkHealth, checkRobots, checkSignedOutRedirect, checkCrossSiteRefused, runSmoke, CROSS_SITE_ROUTES, PUBLIC_PAGES, type Res } from "../lib/smoke.ts";

const GOOD = {
  "strict-transport-security": "max-age=63072000; includeSubDomains; preload",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "content-security-policy": "default-src 'self'; frame-ancestors 'none'; object-src 'none'"
};
const res = (status: number, h: Record<string, string> = {}, body = ""): Res => ({ status, headers: new Headers(h), body, location: h.location ?? null });

test("security headers: all present passes, any missing or weak fails", () => {
  assert.equal(checkHeaders("/", res(200, GOOD)).ok, true);
  const { "x-frame-options": _, ...noFrame } = GOOD;
  assert.match(checkHeaders("/", res(200, noFrame)).detail, /x-frame-options/);
  assert.equal(checkHeaders("/", res(200, { ...GOOD, "content-security-policy": "default-src 'self'; frame-ancestors 'none'; script-src 'unsafe-eval'" })).ok, false);
  assert.equal(checkHeaders("/", res(200, { ...GOOD, "x-powered-by": "Next.js" })).ok, false);
});

test("staging must be noindex, production must not", () => {
  assert.equal(checkRobots(res(200, { "x-robots-tag": "noindex, nofollow" }), false).ok, true);
  assert.equal(checkRobots(res(200), false).ok, false);
  assert.equal(checkRobots(res(200), true).ok, true);
  assert.equal(checkRobots(res(200, { "x-robots-tag": "noindex" }), true).ok, false);
});

test("health: needs db ok, the right environment and no caching", () => {
  const body = (o: object) => JSON.stringify({ ok: true, commit: "abc1234", db: "ok", ...o });
  assert.equal(checkHealth(res(200, { "cache-control": "no-store" }, body({ env: "staging" })), false).ok, true);
  assert.equal(checkHealth(res(200, { "cache-control": "no-store" }, body({ env: "staging" })), true).ok, false, "staging build on the production URL");
  assert.equal(checkHealth(res(503, { "cache-control": "no-store" }, body({ ok: false, db: "down", env: "production" })), true).ok, false);
  assert.equal(checkHealth(res(200, {}, body({ env: "production" })), true).ok, false, "cached health");
  assert.equal(checkHealth(res(200, {}, "<html>"), false).ok, false);
});

test("signed-out workspace redirects to login; cross-site posts get 403", () => {
  assert.equal(checkSignedOutRedirect(res(307, { location: "/login?next=%2Fapp" })).ok, true);
  assert.equal(checkSignedOutRedirect(res(200)).ok, false);
  assert.equal(checkCrossSiteRefused("/api/waitlist", res(403)).ok, true);
  assert.equal(checkCrossSiteRefused("/api/waitlist", res(200)).ok, false);
});

test("runSmoke only reads, apart from cross-site posts that must be refused", async () => {
  const calls: { path: string; method: string; origin: string | null }[] = [];
  const checks = await runSmoke(async (path, init = {}) => {
    const method = init.method ?? "GET";
    calls.push({ path, method, origin: new Headers(init.headers).get("origin") });
    if (path === "/api/health") return res(200, { "cache-control": "no-store" }, JSON.stringify({ ok: true, env: "staging", db: "ok", commit: "abc1234" }));
    if (path === "/app") return res(307, { location: "/login?next=%2Fapp" });
    if (method === "POST") return res(403);
    return res(200, { ...GOOD, "x-robots-tag": "noindex, nofollow" });
  }, false);
  assert.ok(checks.every((c) => c.ok), checks.filter((c) => !c.ok).map((c) => c.name).join(", "));
  const posts = calls.filter((c) => c.method !== "GET");
  assert.deepEqual(posts.map((c) => c.path), CROSS_SITE_ROUTES);
  assert.ok(posts.every((c) => c.origin === "https://smoke-test.invalid"));
  for (const p of PUBLIC_PAGES) assert.ok(calls.some((c) => c.path === p), p);
});

test("health route reveals no secrets and is never cached", () => {
  const src = readFileSync(new URL("../app/api/health/route.ts", import.meta.url), "utf8");
  assert.ok(!/SERVICE_ROLE|ANTHROPIC|ELEVENLABS|STRIPE/.test(src), "no server secrets referenced");
  assert.match(src, /no-store/);
  assert.match(src, /crossSite\(/);
  assert.match(src, /export async function GET/);
  assert.ok(!/export async function (POST|PUT|DELETE|PATCH)/.test(src), "GET only");
});
