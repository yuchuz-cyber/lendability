// Redaction check against synthetic layouts modelled on the three bureau report formats.
// Every value here is invented test data: SSNs come from the 987-65-432x range reserved
// for advertising, and account numbers are made up. No real person's data is used.
import { test } from "node:test";
import assert from "node:assert/strict";
import { findSensitive, findScore, type Item } from "../lib/redact.ts";

type Row = { cells: string[]; must?: string[] };
const build = (rows: Row[]) => {
  const items: Item[] = [];
  const must = new Set<number>();
  rows.forEach((r, n) => r.cells.forEach((str, i) => {
    if (r.must?.includes(str)) must.add(items.length);
    items.push({ str, x: i * 120, y: n * 18, w: 110, h: 12, line: n });
  }));
  return { items, must };
};
const check = (name: string, rows: Row[], keep: string[]) => {
  const { items, must } = build(rows);
  const hit = new Set(findSensitive(items).map(h => h.item));
  const missed = [...must].filter(i => !hit.has(i)).map(i => items[i].str);
  assert.deepEqual(missed, [], `${name}: sensitive values left visible`);
  const over = items.map((it, i) => (hit.has(i) && keep.includes(it.str) ? it.str : null)).filter(Boolean);
  assert.deepEqual(over, [], `${name}: values the investor needs were blacked out`);
};

test("Experian-style layout", () => {
  check("Experian", [
    { cells: ["Personal information"] },
    { cells: ["Name", "JORDAN Q SAMPLE"] },
    { cells: ["Social Security number", "XXX-XX-4320"], must: ["XXX-XX-4320"] },
    { cells: ["Year of birth", "1971"], must: ["1971"] },
    { cells: ["FICO® Score 8", "712"] },
    { cells: ["Account name", "SAMPLE BANK CARD"] },
    { cells: ["Account number", "441712XXXXXX"], must: ["441712XXXXXX"] },
    { cells: ["Balance", "$2,340", "Credit limit", "$5,000"] },
    { cells: ["Date opened", "03/2018", "Status", "Open/Never late"] }
  ], ["712", "$2,340", "$5,000", "03/2018", "SAMPLE BANK CARD"]);
});

test("Equifax-style layout", () => {
  check("Equifax", [
    { cells: ["Personal Information"] },
    { cells: ["SSN:", "***-**-4321"], must: ["***-**-4321"] },
    { cells: ["Date of Birth:", "04/12/1971"], must: ["04/12/1971"] },
    { cells: ["Credit Score", "698"] },
    { cells: ["SAMPLE AUTO FINANCE"] },
    { cells: ["Account Number:", "*********1234"], must: ["*********1234"] },
    { cells: ["Reported Balance:", "$14,210", "Date Opened:", "Jun 12, 2020"] }
  ], ["698", "$14,210", "Jun 12, 2020", "SAMPLE AUTO FINANCE"]);
});

test("TransUnion-style layout", () => {
  check("TransUnion", [
    { cells: ["Personal Information"] },
    { cells: ["SSN", "XXX-XX-4322"], must: ["XXX-XX-4322"] },
    { cells: ["Date of Birth", "04/1971"], must: ["04/1971"] },
    { cells: ["VantageScore 3.0", "705"] },
    { cells: ["SAMPLE MORTGAGE CO"] },
    { cells: ["Account Number", "551233****"], must: ["551233****"] },
    { cells: ["Balance", "$212,500", "High Balance", "$240,000"] },
    { cells: ["Date Opened", "08/15/2019", "Pay Status", "Current"] }
  ], ["705", "$212,500", "$240,000", "08/15/2019", "SAMPLE MORTGAGE CO"]);
});

test("column-header tables: label above, value below", () => {
  check("Columns", [
    { cells: ["Name", "Date of Birth", "Social Security Number"] },
    { cells: ["JORDAN Q SAMPLE", "04/12/1971", "XXX-XX-4324"], must: ["04/12/1971", "XXX-XX-4324"] },
    { cells: ["Account Number", "Date Opened", "Balance", "Credit Score"] },
    { cells: ["4417****", "03/2018", "$2,340", "712"], must: ["4417****"] },
    { cells: ["Creditor", "Date Reported", "Account Type"] },
    { cells: ["SAMPLE BANK", "11/20/2026", "Revolving"] }
  ], ["03/2018", "$2,340", "712", "SAMPLE BANK", "11/20/2026", "Revolving", "JORDAN Q SAMPLE"]);
});

test("unmasked numbers are caught even without a label", () => {
  check("Unlabelled", [
    { cells: ["Reference", "987-65-4323"], must: ["987-65-4323"] },
    { cells: ["Card", "4417 1234 5678 9012"], must: ["4417 1234 5678 9012"] }
  ], []);
});

test("score is found on each bureau layout", () => {
  assert.equal(findScore("Personal information FICO® Score 8 712 Account name"), 712);
  assert.equal(findScore("Credit Score 698 SAMPLE AUTO FINANCE"), 698);
  assert.equal(findScore("VantageScore 3.0 705 SAMPLE MORTGAGE CO"), 705);
});
