import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { scrubTicket } from "../lib/ticketscrub.ts";

// Invented values only.
test("Social Security numbers are removed", () => {
  assert.equal(scrubTicket("my SSN is 123-45-6789 ok"), "my SSN is [removed] ok");
  assert.equal(scrubTicket("ssn 123 45 6789"), "ssn [removed]");
});

test("account numbers are removed", () => {
  assert.equal(scrubTicket("acct 4000 1234 5678 9010 closed"), "acct [removed] closed");
});

test("dates of birth are removed in numeric, ISO and written forms", () => {
  assert.equal(scrubTicket("born 4/7/1981"), "born [removed]");
  assert.equal(scrubTicket("DOB 1981-04-07."), "DOB [removed].");
  assert.equal(scrubTicket("born April 7, 1981 in PA"), "born [removed] in PA");
  assert.equal(scrubTicket("born Sept. 21st 1979"), "born [removed]");
});

test("recent dates, prices and short numbers stay readable", () => {
  const s = "Charged $99 on 12/03/2026, then again on Dec 4, 2026. Ticket 42, plan Pro.";
  assert.equal(scrubTicket(s), s);
});

test("the database trigger mirrors the same rules and is locked from the API", () => {
  const sql = readFileSync(join(import.meta.dirname, "..", "supabase", "migrations", "0005_public_form_guards.sql"), "utf8").toLowerCase();
  assert.match(sql, /before insert or update of message on public\.support_tickets/);
  assert.match(sql, /revoke execute on function public\.scrub_support_ticket\(\) from public, anon, authenticated/);
  assert.match(sql, /waitlist_state_code/);
  assert.match(sql, /waitlist_loan_type/);
});

test("the contact form route uses the shared scrubber", () => {
  const route = readFileSync(join(import.meta.dirname, "..", "app", "api", "support", "route.ts"), "utf8");
  assert.match(route, /scrubTicket\(/);
});
