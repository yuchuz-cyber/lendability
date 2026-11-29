// Export a document builder's lender-ready text to PDF or Word (.docx).
// Builders produce monospaced plain text with aligned columns, so both formats
// use a fixed-width font (Courier / Courier New) to keep the columns lined up.
// Everything runs in the browser; nothing is uploaded.

export type ExportFormat = "pdf" | "docx";

const BRAND = "Prepared with Lendability";
const MAX_COLS = 84; // fits 10pt Courier inside 0.75in margins on US Letter

/** Replace characters the standard PDF fonts cannot encode and normalize line endings. */
export function cleanText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, "    ")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/ /g, " ")
    .replace(/[^\n\x20-\x7E¡-ÿ]/gu, "?");
}

/** Hard-wrap long lines at a word boundary when possible, keeping short lines untouched. */
export function wrapLines(text: string, cols = MAX_COLS): string[] {
  const out: string[] = [];
  for (const raw of cleanText(text).split("\n")) {
    let s = raw.replace(/\s+$/, "");
    while (s.length > cols) {
      let cut = s.lastIndexOf(" ", cols);
      if (cut < cols * 0.5) cut = cols;
      out.push(s.slice(0, cut).replace(/\s+$/, ""));
      s = s.slice(cut).replace(/^ /, "");
    }
    out.push(s);
  }
  return out;
}

export function exportFileName(kind: string, format: ExportFormat, date = new Date()): string {
  const safe = kind.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "document";
  return `lendability-${safe}-${date.toISOString().slice(0, 10)}.${format}`;
}

/* ------------------------------------------------------------------ PDF */

export async function textToPdf(title: string, text: string): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  doc.setTitle(cleanText(title));
  doc.setProducer("Lendability");
  doc.setCreator("Lendability");
  const mono = await doc.embedFont(StandardFonts.Courier);
  const sans = await doc.embedFont(StandardFonts.Helvetica);
  const W = 612, H = 792, M = 54, size = 10, lead = 13;
  const perPage = Math.floor((H - M * 2 - 30) / lead);
  const lines = wrapLines(text);
  const pages = Math.max(1, Math.ceil(lines.length / perPage));
  for (let p = 0; p < pages; p++) {
    const page = doc.addPage([W, H]);
    let y = H - M;
    lines.slice(p * perPage, (p + 1) * perPage).forEach(l => {
      if (l) page.drawText(l, { x: M, y, size, font: mono, color: rgb(0.1, 0.1, 0.12) });
      y -= lead;
    });
    const foot = `${BRAND}  |  Page ${p + 1} of ${pages}`;
    page.drawText(foot, { x: M, y: M - 24, size: 8, font: sans, color: rgb(0.45, 0.45, 0.5) });
  }
  return doc.save();
}

/* ----------------------------------------------------------------- DOCX */

const xmlEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function documentXml(text: string): string {
  const para = (l: string, bold = false) =>
    `<w:p><w:pPr><w:spacing w:after="0" w:line="260" w:lineRule="auto"/></w:pPr>` +
    (l ? `<w:r><w:rPr>${bold ? "<w:b/>" : ""}<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" w:cs="Courier New"/><w:sz w:val="19"/></w:rPr><w:t xml:space="preserve">${xmlEsc(l)}</w:t></w:r>` : "") +
    `</w:p>`;
  const lines = wrapLines(text);
  const body = lines.map((l, i) => para(l, i === 0)).join("");
  const footer = `<w:sectPr><w:footerReference w:type="default" r:id="rIdFooter"/><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080" w:header="720" w:footer="540" w:gutter="0"/></w:sectPr>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${body}${footer}</w:body></w:document>`;
}

const FOOTER_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:color w:val="737380"/><w:sz w:val="16"/></w:rPr><w:t xml:space="preserve">${BRAND}  |  Page </w:t></w:r><w:fldSimple w:instr="PAGE"><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/><w:color w:val="737380"/><w:sz w:val="16"/></w:rPr><w:t>1</w:t></w:r></w:fldSimple></w:p></w:ftr>`;

function docxParts(title: string, text: string): [string, string][] {
  const now = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  return [
    ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`],
    ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`],
    ["docProps/core.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xmlEsc(cleanText(title))}</dc:title><dc:creator>Lendability</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created></cp:coreProperties>`],
    ["word/_rels/document.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdFooter" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>`],
    ["word/document.xml", documentXml(text)],
    ["word/footer1.xml", FOOTER_XML],
  ];
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
export function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Minimal ZIP writer (stored, no compression) — enough for an Office Open XML package. */
export function zipStore(files: [string, Uint8Array][]): Uint8Array {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [], central: Uint8Array[] = [];
  let offset = 0;
  for (const [name, data] of files) {
    const n = enc.encode(name), crc = crc32(data);
    const local = new Uint8Array(30 + n.length), lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true); lv.setUint16(12, 0x21, true); // 1980-01-01 00:00
    lv.setUint32(14, crc, true); lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true);
    lv.setUint16(26, n.length, true); local.set(n, 30);
    const cen = new Uint8Array(46 + n.length), cv = new DataView(cen.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
    cv.setUint16(12, 0, true); cv.setUint16(14, 0x21, true);
    cv.setUint32(16, crc, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true);
    cv.setUint16(28, n.length, true); cv.setUint32(42, offset, true); cen.set(n, 46);
    chunks.push(local, data); central.push(cen);
    offset += local.length + data.length;
  }
  const cenSize = central.reduce((s, c) => s + c.length, 0);
  const end = new Uint8Array(22), ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
  ev.setUint32(12, cenSize, true); ev.setUint32(16, offset, true);
  const all = [...chunks, ...central, end], out = new Uint8Array(all.reduce((s, c) => s + c.length, 0));
  let p = 0; for (const c of all) { out.set(c, p); p += c.length; }
  return out;
}

export function textToDocx(title: string, text: string): Uint8Array {
  const enc = new TextEncoder();
  return zipStore(docxParts(title, text).map(([n, s]) => [n, enc.encode(s)]));
}

export const MIME: Record<ExportFormat, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export async function exportDocument(title: string, text: string, format: ExportFormat): Promise<Uint8Array> {
  return format === "pdf" ? textToPdf(title, text) : textToDocx(title, text);
}
