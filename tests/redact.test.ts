import { test } from "node:test";
import assert from "node:assert/strict";
import { findSensitive, findScore, type Item } from "../lib/redact.ts";

const line = (n: number, ...strs: string[]): Item[] => strs.map((str, i) => ({ str, x: i * 100, y: n * 20, w: 90, h: 12, line: n }));
const hitText = (items: Item[]) => findSensitive(items).map(h => `${h.type}:${items[h.item].str}`).sort();

test("full and masked Social Security numbers", () => {
  assert.deepEqual(hitText([...line(1, "SSN:", "123-45-6789"), ...line(2, "Social Security", "XXX-XX-4321")]), ["ssn:123-45-6789", "ssn:XXX-XX-4321"]);
});
test("SSN split across text items is still caught", () => {
  const items = line(1, "123", "-45-", "6789");
  assert.equal(findSensitive(items).length, 3);
});
test("date of birth only next to a birth label", () => {
  const items = [...line(1, "Date of Birth", "04/12/1971"), ...line(2, "Report date", "11/20/2026")];
  assert.deepEqual(hitText(items), ["dob:04/12/1971"]);
});
test("account numbers by label and by length", () => {
  const items = [...line(1, "Account #", "4417XXXXXXXX9921"), ...line(2, "Balance", "$12,345"), ...line(3, "Ref", "5512 3344 9988 1122"), ...line(4, "Opened", "2019")];
  assert.deepEqual(hitText(items), ["account:4417XXXXXXXX9921", "account:5512 3344 9988 1122"]);
});
test("scores, balances and years are left alone", () => {
  assert.deepEqual(hitText([...line(1, "FICO Score 8", "712"), ...line(2, "Credit limit", "$5,000"), ...line(3, "Opened", "03/2018")]), []);
});
test("score extraction", () => {
  assert.equal(findScore("Your FICO Score 8 is 712 as of today"), 712);
  assert.equal(findScore("VantageScore 3.0: 688"), 688);
  assert.equal(findScore("Balance 1200 limit 900"), null);
});
