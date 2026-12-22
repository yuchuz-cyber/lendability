import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { SHOW_PRICING } from "../lib/config.ts";

// Test site / soft launch: no prices anywhere public until Sunny announces paid plans.
// These checks fail if a future change shows pricing while SHOW_PRICING is false.
const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8");
const PRICE = /\$\s?\d{2,3}\b|\b(49|99|199)\s*(\/|per)\s*(month|mo|loan file)\b/i;
const HELP_SLUGS = ["getting-started", "faq", "cancel", "credit-report", "security", "account", "lenders"];

test("pricing stays hidden for the soft launch", () => {
  assert.equal(SHOW_PRICING, false, "flip only when paid plans are announced, and update this test then");
});

test("help center leaves out the plans article and no listed article shows a price", () => {
  const content = read("lib/content.ts");
  assert.match(content, /filter\(s => SHOW_PRICING \|\| s !== "plans"\)/, "plans article must be filtered by SHOW_PRICING");
  for (const slug of HELP_SLUGS) {
    const md = read(`content/help/${slug}.md`);
    assert.doesNotMatch(md, PRICE, `content/help/${slug}.md shows a price`);
    assert.doesNotMatch(md, /\/help\/plans/, `content/help/${slug}.md links to the hidden plans article`);
  }
});

test("landing page, header and account note only show pricing behind SHOW_PRICING", () => {
  const home = read("app/page.tsx");
  assert.match(home, /\{SHOW_PRICING && <section id="pricing">/, "pricing section must be gated");
  const chrome = read("components/SiteChrome.tsx");
  assert.match(chrome, /\{SHOW_PRICING && <Link href="\/#pricing">/, "header Pricing link must be gated");
  for (const [file, src] of [["components/SiteChrome.tsx", chrome], ["app/page.tsx", home]] as const) {
    const ungated = src.split("\n").filter(l => /href="\/(help\/plans|#pricing)"/.test(l) && !/SHOW_PRICING/.test(l));
    // app/page.tsx's link sits inside the gated pricing section, which is the only place it may appear.
    if (file === "app/page.tsx") {
      const section = src.slice(src.indexOf("{SHOW_PRICING && <section"), src.indexOf("</section>", src.indexOf("{SHOW_PRICING && <section")));
      for (const l of ungated) assert.ok(section.includes(l.trim()), `${file}: pricing link outside the gated section`);
    } else assert.deepEqual(ungated, [], `${file}: ungated pricing link`);
  }
  const account = read("app/app/account/page.tsx");
  const offNote = account.split("\n").find(l => l.includes("!access.billing &&"));
  assert.ok(offNote, "billing-off note exists");
  assert.match(offNote!, /\{SHOW_PRICING && <><Link href="\/help\/plans">/, "billing-off note must gate the plans link");
});
