import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { cleanText, wrapLines, exportFileName, textToPdf, textToDocx, crc32 } from "../lib/docexport.ts";

const SAMPLE = ["RENT ROLL", "123 Main St", "As of 2026-11-29", "-".repeat(72), "Unit  Status / tenant      Bd/Ba  Rent", "1     Occupied            2/1    $1,450"].join("\n");

test("cleanText maps smart punctuation and drops unsupported characters", () => {
  assert.equal(cleanText("“Hi” — it’s…\r\nnext\t1"), '"Hi" - it\'s...\nnext    1');
  assert.equal(cleanText("ok \u{1F600}"), "ok ?");
});

test("wrapLines keeps aligned columns and wraps long prose", () => {
  const lines = wrapLines(SAMPLE);
  assert.equal(lines.length, 6);
  assert.equal(lines[3], "-".repeat(72));
  const long = wrapLines("word ".repeat(60), 40);
  assert.ok(long.every(l => l.length <= 40));
  assert.equal(long.join(" ").split(/\s+/).filter(Boolean).length, 60);
  assert.ok(wrapLines("x".repeat(100), 40).every(l => l.length <= 40));
});

test("file names are safe and dated", () => {
  assert.equal(exportFileName("Rent roll", "pdf", new Date("2026-11-29T12:00:00Z")), "lendability-rent-roll-2026-11-29.pdf");
  assert.equal(exportFileName("", "docx", new Date("2026-11-29T12:00:00Z")), "lendability-document-2026-11-29.docx");
});

test("PDF export is a valid PDF and paginates long documents", async () => {
  const one = await PDFDocument.load(await textToPdf("Rent roll", SAMPLE));
  assert.equal(one.getPageCount(), 1);
  assert.equal(one.getTitle(), "Rent roll");
  const many = await PDFDocument.load(await textToPdf("Long", Array.from({ length: 150 }, (_, i) => `Line ${i}`).join("\n")));
  assert.ok(many.getPageCount() >= 3);
});

function unzip(buf: Uint8Array): Map<string, string> {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), dec = new TextDecoder(), out = new Map<string, string>();
  let p = 0;
  while (v.getUint32(p, true) === 0x04034b50) {
    const crc = v.getUint32(p + 14, true), size = v.getUint32(p + 18, true), nl = v.getUint16(p + 26, true);
    const name = dec.decode(buf.subarray(p + 30, p + 30 + nl)), data = buf.subarray(p + 30 + nl, p + 30 + nl + size);
    assert.equal(crc32(data), crc, `crc for ${name}`);
    out.set(name, dec.decode(data));
    p += 30 + nl + size;
  }
  return out;
}

test("crc32 matches the standard check value", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
});

test("Word export is a well-formed docx package with escaped text", () => {
  const parts = unzip(textToDocx("Letter <draft>", "LETTER OF EXPLANATION\nA & B <co>"));
  for (const n of ["[Content_Types].xml", "_rels/.rels", "word/document.xml", "word/_rels/document.xml.rels", "word/footer1.xml", "docProps/core.xml"]) assert.ok(parts.has(n), n);
  const doc = parts.get("word/document.xml")!;
  assert.match(doc, /A &amp; B &lt;co&gt;/);
  assert.match(doc, /Courier New/);
  assert.match(parts.get("docProps/core.xml")!, /Letter &lt;draft&gt;/);
});
