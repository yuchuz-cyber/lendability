// Error monitoring without a paid service: browser and server errors are scrubbed
// of anything that looks like personal data, then written as one structured JSON
// line to the server log, where Vercel's runtime logs keep them searchable.
// Never logs request bodies, document text, or user-entered values.

export type ErrorReport = {
  source: "client" | "server";
  message: string;
  digest?: string;
  path?: string;
  stack?: string;
  env?: string;
  at: string;
};

const MAX = { message: 500, stack: 2000, path: 200, digest: 64 };

// Order matters: emails and dates before the generic long-number rule.
export function scrubPII(input: unknown): string {
  let s = String(input ?? "");
  s = s.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]");
  s = s.replace(/\b\d{3}[-\s]\d{2}[-\s]\d{4}\b/g, "[ssn]");
  s = s.replace(/\b\d{9}\b/g, "[number]");
  s = s.replace(/\b(?:0?[1-9]|1[0-2])[\/-](?:0?[1-9]|[12]\d|3[01])[\/-](?:19|20)\d{2}\b/g, "[date]");
  s = s.replace(/\b(?:19|20)\d{2}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])\b/g, "[date]");
  s = s.replace(/\b(?:\d[-\s]?){8,19}\b/g, "[number]");
  // Query strings can carry tokens or emails; keep only the path.
  s = s.replace(/(https?:\/\/[^\s?#]+)[?#][^\s)]*/g, "$1");
  return s;
}

const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n) + "…" : s);

export function cleanPath(p: unknown): string | undefined {
  if (typeof p !== "string" || !p.startsWith("/")) return undefined;
  return cut(scrubPII(p.split(/[?#]/)[0]), MAX.path);
}

export function buildReport(raw: Record<string, unknown>, source: ErrorReport["source"], env?: string, now = new Date()): ErrorReport | null {
  const message = cut(scrubPII(raw.message).trim(), MAX.message);
  if (!message) return null;
  const r: ErrorReport = { source, message, at: now.toISOString() };
  if (typeof raw.digest === "string" && /^[\w-]{1,64}$/.test(raw.digest)) r.digest = raw.digest;
  const path = cleanPath(raw.path);
  if (path) r.path = path;
  if (raw.stack) r.stack = cut(scrubPII(raw.stack), MAX.stack);
  if (env) r.env = env;
  return r;
}

export function logReport(r: ErrorReport) {
  console.error("[lendability-error] " + JSON.stringify(r));
}

// Browser side: fire-and-forget, never throws, never retries.
export function reportClientError(error: Error & { digest?: string }) {
  try {
    const body = JSON.stringify({ message: error?.message, digest: error?.digest, stack: error?.stack, path: typeof location !== "undefined" ? location.pathname : undefined });
    if (typeof navigator !== "undefined" && navigator.sendBeacon) navigator.sendBeacon("/api/client-error", new Blob([body], { type: "application/json" }));
    else fetch("/api/client-error", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => {});
  } catch { /* reporting must never break the page */ }
}
