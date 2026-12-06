// On-device credit report redaction.
// The original file never leaves the browser. Each page is drawn to a canvas, sensitive
// text is found in the PDF's text layer and covered with solid black boxes, and the
// output PDF is rebuilt from those flattened images, so no hidden text survives.

export type HitType = "ssn" | "dob" | "account";
export type Item = { str: string; x: number; y: number; w: number; h: number; line: number };
export type Hit = { type: HitType; item: number };
export type PagePreview = { dataUrl: string; width: number; height: number; hits: number };
export type RedactResult = {
  pdfBytes: Uint8Array;
  previews: PagePreview[];
  counts: Record<HitType, number>;
  total: number;
  score: number | null;
  textLayer: boolean;
  pages: number;
};

const MONTHS = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?";
const RE = {
  ssn: /\b\d{3}[-\s.]?\d{2}[-\s.]?\d{4}\b|(?<![0-9a-z*•#])[x*•#]{3}[-\s]?[x*•#]{2}[-\s]?\d{4}\b/gi,
  ssnLabel: /social\s*security|\bssn\b|\bss#|\bsocial\b/i,
  dobLabel: /date\s*of\s*birth|birth\s*date|\bd\.?o\.?b\b|\bborn\b|year\s*of\s*birth|birth\s*year/i,
  date: new RegExp(`\\b\\d{1,2}[/\\-.]\\d{1,2}[/\\-.]\\d{2,4}\\b|\\b\\d{4}-\\d{2}-\\d{2}\\b|\\b${MONTHS}\\s+\\d{1,2},?\\s+\\d{4}\\b|\\b\\d{1,2}[/\\-]\\d{4}\\b|\\b(?:19|20)\\d{2}\\b`, "gi"),
  acctLabel: /account|acct|acc\s*#|loan\s*(?:no|number|#)|card\s*(?:no|number|#)|member\s*(?:no|number|#)|reference\s*(?:no|number|#)/i,
  acctToken: /[0-9xX*•][0-9xX*•#]{3,}(?:[-\s][0-9xX*•#]{2,})*/g,
  longNumber: /\b(?:\d[-\s]?){8,19}\b/g
};

// Lines are y/4 in page pixels at scale 2, so 12 units is roughly two rows of 10-12pt text.
const MAX_HEADER_GAP = 12;

/** Find which text items on a page hold sensitive data. Pure: tested without a browser. */
export function findSensitive(items: Item[]): Hit[] {
  const hits = new Map<number, HitType>();
  const lines = new Map<number, number[]>();
  items.forEach((it, i) => { if (!lines.has(it.line)) lines.set(it.line, []); lines.get(it.line)!.push(i); });
  for (const idxs of lines.values()) {
    // Run every rule twice: once with items joined by spaces, once joined tight,
    // so a number split across several text items is still recognised.
    for (const sep of [" ", ""]) {
    let text = "";
    const spans: [number, number, number][] = [];
    for (const i of idxs) { const s = text.length; text += items[i].str; spans.push([s, text.length, i]); text += sep; }
    const mark = (re: RegExp, type: HitType, test?: (m: string) => boolean) => {
      re.lastIndex = 0;
      for (let m = re.exec(text); m; m = re.exec(text)) {
        if (test && !test(m[0])) continue;
        const a = m.index, b = m.index + m[0].length;
        for (const [s, e, i] of spans) if (s < b && e > a && !hits.has(i)) hits.set(i, type);
        if (m[0].length === 0) re.lastIndex++;
      }
    };
    const digits = (s: string) => (s.match(/\d/g) || []).length;
    mark(RE.ssn, "ssn");
    if (RE.ssnLabel.test(text)) mark(/[0-9xX*•#][0-9xX*•#\-\s]{3,}/g, "ssn", m => digits(m) >= 4 || /[x*•#]{3}/i.test(m));
    if (RE.dobLabel.test(text)) mark(RE.date, "dob");
    if (RE.acctLabel.test(text)) mark(RE.acctToken, "account", m => digits(m) >= 4 && !/^(?:19|20)\d{2}$/.test(m.trim()));
    mark(RE.longNumber, "account", m => digits(m) >= 8);
    }
  }
  // Table layouts: the label is a column header on the line above and the value sits
  // below it in the same column (common on Equifax and TransUnion reports).
  const order = [...lines.keys()].sort((a, b) => a - b);
  const digitCount = (s: string) => (s.match(/\d/g) || []).length;
  const full = (re: RegExp, s: string) => { re.lastIndex = 0; const m = re.exec(s); return !!m && m[0].length >= s.replace(/\s/g, "").length * 0.6; };
  for (let k = 1; k < order.length; k++) {
    const above = order[k - 1], here = order[k];
    if (here - above > MAX_HEADER_GAP) continue;
    for (const i of lines.get(here)!) {
      if (hits.has(i)) continue;
      const it = items[i], s = it.str.trim();
      const headers = lines.get(above)!.map(j => items[j]).filter(h => h.x < it.x + it.w && it.x < h.x + h.w);
      for (const h of headers) {
        if (RE.dobLabel.test(h.str) && full(RE.date, s)) { hits.set(i, "dob"); break; }
        if (RE.ssnLabel.test(h.str) && (digitCount(s) >= 4 || /[x*•#]{3}/i.test(s)) && /^[0-9xX*•#\-\s]+$/.test(s)) { hits.set(i, "ssn"); break; }
        if (RE.acctLabel.test(h.str) && digitCount(s) >= 4 && /^[0-9xX*•#\-\s]+$/.test(s) && !/^(?:19|20)\d{2}$/.test(s)) { hits.set(i, "account"); break; }
      }
    }
  }
  return [...hits.entries()].map(([item, type]) => ({ item, type }));
}

/** Best guess at the credit score printed in the report. The user confirms it. */
export function findScore(allText: string): number | null {
  const re = /(fico(?:\s*score)?|vantage\s*score|credit\s*score|your\s*score|score)(?:\s*\d{1,2}(?:\.\d)?\b)?[^0-9]{0,40}?([3-8]\d{2})\b/gi;
  for (let m = re.exec(allText); m; m = re.exec(allText)) {
    const n = Number(m[2]);
    if (n >= 300 && n <= 850) return n;
  }
  return null;
}

export async function redactFile(file: File, onProgress?: (msg: string) => void): Promise<RedactResult> {
  const { PDFDocument } = await import("pdf-lib");
  const out = await PDFDocument.create();
  const counts: Record<HitType, number> = { ssn: 0, dob: 0, account: 0 };
  const previews: PagePreview[] = [];
  let allText = "";

  const addCanvas = async (canvas: HTMLCanvasElement, wPt: number, hPt: number) => {
    const blob: Blob = await new Promise(res => canvas.toBlob(b => res(b!), "image/jpeg", 0.88));
    const img = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
    const page = out.addPage([wPt, hPt]);
    page.drawImage(img, { x: 0, y: 0, width: wPt, height: hPt });
  };
  const preview = (canvas: HTMLCanvasElement, hits: number) => {
    const s = document.createElement("canvas"), k = Math.min(1, 520 / canvas.width);
    s.width = canvas.width * k; s.height = canvas.height * k;
    s.getContext("2d")!.drawImage(canvas, 0, 0, s.width, s.height);
    previews.push({ dataUrl: s.toDataURL("image/jpeg", 0.75), width: s.width, height: s.height, hits });
  };

  if (file.type.startsWith("image/")) {
    const bmp = await createImageBitmap(file);
    const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height;
    c.getContext("2d")!.drawImage(bmp, 0, 0);
    await addCanvas(c, bmp.width * 0.75, bmp.height * 0.75);
    preview(c, 0);
    return { pdfBytes: await out.save(), previews, counts, total: 0, score: null, textLayer: false, pages: 1 };
  }

  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
  if (doc.numPages > 40) throw new Error("This report has more than 40 pages. Upload the summary section or split the file.");
  let textChars = 0;
  for (let p = 1; p <= doc.numPages; p++) {
    onProgress?.(`Checking page ${p} of ${doc.numPages}`);
    const page = await doc.getPage(p);
    const base = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: 2 });
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(vp.width); canvas.height = Math.ceil(vp.height);
    const ctx = canvas.getContext("2d")!;
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    const tc = await page.getTextContent();
    const items: Item[] = [];
    for (const raw of tc.items as Array<{ str?: string; transform: number[]; width: number }>) {
      if (!raw.str || !raw.str.trim()) continue;
      const t = pdfjs.Util.transform(vp.transform, raw.transform);
      const h = Math.hypot(t[2], t[3]);
      items.push({ str: raw.str, x: t[4], y: t[5] - h, w: raw.width * vp.scale, h: h * 1.25, line: Math.round(t[5] / 4) });
      textChars += raw.str.length;
      allText += raw.str + " ";
    }
    allText += "\n";
    const hits = findSensitive(items);
    ctx.fillStyle = "#000";
    for (const { item, type } of hits) {
      const it = items[item];
      ctx.fillRect(it.x - 3, it.y - 3, Math.max(it.w, 10) + 6, it.h + 4);
      counts[type]++;
    }
    await addCanvas(canvas, base.width, base.height);
    preview(canvas, hits.length);
  }
  return { pdfBytes: await out.save(), previews, counts, total: counts.ssn + counts.dob + counts.account, score: findScore(allText), textLayer: textChars > 80, pages: doc.numPages };
}
