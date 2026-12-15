import { test } from "node:test";
import assert from "node:assert/strict";
import { formatAsOf, toEnginePrograms, type ProgramRow } from "../lib/lenders.ts";

const row = (o: Partial<ProgramRow> = {}): ProgramRow => ({
  lender: "Kiavi", program: "Fix-and-flip", product: "flip", rate: "7.750", rate_text: "As low as 7.75%",
  points_text: "Not published", leverage_text: "Up to 100% of cost", min_fico: null, min_loan: "100000", max_loan: 5000000,
  speed_text: "12 to 24 months", note: "n", source_url: "https://www.kiavi.com/loans/fix-and-flip", as_of: "2026-11-24", sort_order: 1, ...o
});

test("as-of dates format as a readable date and reject bad input", () => {
  assert.equal(formatAsOf("2026-11-24"), "November 24, 2026");
  assert.equal(formatAsOf("2026-02-30"), "");
  assert.equal(formatAsOf("Nov 24"), "");
});

test("rows map to the engine shape with numeric fields parsed", () => {
  const [p] = toEnginePrograms([row()]);
  assert.equal(p.rate, 7.75);
  assert.equal(p.min, 100000);
  assert.equal(p.max, 5000000);
  assert.equal(p.fico, null);
  assert.equal(p.asOf, "November 24, 2026");
  assert.equal(p.url, "https://www.kiavi.com/loans/fix-and-flip");
});

test("unusable rows are dropped and order follows sort_order", () => {
  const out = toEnginePrograms([
    row({ program: "B", sort_order: 2 }), row({ program: "A", sort_order: 1 }),
    row({ product: "heloc" }), row({ as_of: "" }), row({ source_url: "javascript:alert(1)" })
  ]);
  assert.deepEqual(out.map(p => p.program), ["A", "B"]);
  assert.deepEqual(toEnginePrograms(null), []);
});

import { ageInDays, isStale, STALE_AFTER_DAYS } from "../lib/lenders.ts";

test("terms older than two weeks are flagged stale", () => {
  const now = new Date(Date.UTC(2026, 11, 12, 15));
  assert.equal(STALE_AFTER_DAYS, 14);
  assert.equal(ageInDays("2026-12-12", now), 0);
  assert.equal(ageInDays("2026-11-28", now), 14);
  assert.equal(isStale("2026-11-28", now), false);
  assert.equal(isStale("2026-11-27", now), true);
  assert.equal(isStale("not a date", now), true);
  const [fresh] = toEnginePrograms([row({ as_of: "2026-12-07" })], now);
  const [old] = toEnginePrograms([row({ as_of: "2026-11-24" })], now);
  assert.equal(fresh.stale, false);
  assert.equal(old.stale, true);
});

test("after a partial refresh, only programs the agent could not confirm show the warning", () => {
  const now = new Date(Date.UTC(2026, 11, 15, 12));
  const out = toEnginePrograms([
    row({ program: "Confirmed", as_of: "2026-12-14", sort_order: 1 }),
    row({ program: "Needs review", as_of: "2026-11-24", sort_order: 2 })
  ], now);
  assert.deepEqual(out.map(p => [p.program, p.stale]), [["Confirmed", false], ["Needs review", true]]);
});
