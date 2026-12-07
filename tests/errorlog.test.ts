import { test } from "node:test";
import assert from "node:assert/strict";
import { scrubPII, buildReport, cleanPath } from "../lib/errorlog.ts";

test("scrubPII removes SSN, account numbers, dates of birth and emails", () => {
  const s = scrubPII("user jo@x.com ssn 123-45-6789 acct 4111 1111 1111 1111 dob 04/12/1980 iso 1980-04-12 raw 123456789");
  for (const bad of ["jo@x.com", "123-45-6789", "4111", "04/12/1980", "1980-04-12", "123456789"]) assert.ok(!s.includes(bad), bad);
  assert.match(s, /\[ssn\]/); assert.match(s, /\[email\]/); assert.match(s, /\[date\]/); assert.match(s, /\[number\]/);
});

test("scrubPII keeps ordinary error text and short numbers", () => {
  assert.equal(scrubPII("TypeError: x is undefined at line 42"), "TypeError: x is undefined at line 42");
});

test("scrubPII drops query strings from URLs", () => {
  assert.equal(scrubPII("at https://a.app/x.js?token=abc#h"), "at https://a.app/x.js");
});

test("buildReport caps sizes, validates digest and path", () => {
  const r = buildReport({ message: "m".repeat(900), digest: "abc123", path: "/app/account?email=a@b.co", stack: "s" }, "client", "staging", new Date("2026-12-07T00:00:00Z"))!;
  assert.equal(r.message.length, 501);
  assert.equal(r.digest, "abc123");
  assert.equal(r.path, "/app/account");
  assert.equal(r.env, "staging");
  assert.equal(r.at, "2026-12-07T00:00:00.000Z");
  assert.equal(buildReport({ message: "x", digest: "<script>" }, "client")!.digest, undefined);
  assert.equal(buildReport({ message: "   " }, "client"), null);
  assert.equal(cleanPath("https://evil"), undefined);
});
