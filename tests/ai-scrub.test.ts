import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { scrubForAI, scrubTicket } from "../lib/ticketscrub.ts";

// Invented values only.
test("advisor text loses SSN, birth-date and account-number shapes", () => {
  assert.equal(scrubForAI("my SSN is 123-45-6789"), "my SSN is [removed]");
  assert.equal(scrubForAI("born 4/7/1981, acct 4000 1234 5678 9010"), "born [removed], acct [removed]");
  assert.equal(scrubForAI("DOB April 7, 1981"), "DOB [removed]");
  assert.equal(scrubForAI("routing 0210000210 checking"), "routing [removed] checking");
});

test("phone numbers, prices, recent dates and addresses stay for letters", () => {
  const s = "Call me at 215-555-0134 or (215) 555-0134 or +1 215.555.0134. Purchase $1,250,000 on 03/15/2026 at 1234 Main St, 19103. Rehab budget 85000.";
  assert.equal(scrubForAI(s), s);
});

test("ticket scrubbing is unchanged (still removes phone-shaped runs)", () => {
  assert.equal(scrubTicket("call 215-555-0134"), "call [removed]");
});

test("advisor and voice routes scrub before calling the AI and voice providers", () => {
  const root = join(import.meta.dirname, "..");
  const advisor = readFileSync(join(root, "app/api/advisor/route.ts"), "utf8");
  assert.match(advisor, /content: scrubForAI\(body\.input\.slice/);
  assert.match(advisor, /content: scrubForAI\(m\.content\.slice/);
  assert.match(advisor, /scrubForAI\(body\.file\.slice/);
  const speak = readFileSync(join(root, "app/api/voice/speak/route.ts"), "utf8");
  assert.match(speak, /scrubForAI\(body\.text\)/);
});
