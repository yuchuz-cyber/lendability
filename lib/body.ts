// Bounded JSON body reader for API routes. req.json() buffers the whole body
// before anything can look at it, so an oversized post (sent with or without a
// Content-Length) costs memory and time before the route's own slicing runs.
// readJson refuses a declared length over the cap up front, then reads the
// stream and stops as soon as the cap is passed.
export const BODY_LIMITS = {
  waitlist: 4 * 1024,       // email, state, loan type, spam trap
  support: 32 * 1024,       // message is cut to 5,000 characters
  speak: 64 * 1024,         // one advisor answer; cut to 1,500 characters
  advisor: 256 * 1024       // last 8 messages, investor file, one prompt
} as const;

export type BodyResult = { ok: true; data: unknown } | { ok: false; status: 400 | 413 };

export async function readJson(req: Request, maxBytes: number): Promise<BodyResult> {
  const declared = req.headers.get("content-length");
  if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > maxBytes)) return { ok: false, status: 413 };
  if (!req.body) return { ok: false, status: 400 };
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) { await reader.cancel().catch(() => {}); return { ok: false, status: 413 }; }
      chunks.push(value);
    }
  } catch { return { ok: false, status: 400 }; }
  const buf = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { buf.set(c, at); at += c.byteLength; }
  try { return { ok: true, data: JSON.parse(new TextDecoder().decode(buf)) }; }
  catch { return { ok: false, status: 400 }; }
}

export const TOO_LARGE = "Request too large";
