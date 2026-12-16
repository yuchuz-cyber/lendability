// Same-origin guard for API routes the browser calls with the signed-in
// cookie or that take public form posts. Browsers send Sec-Fetch-Site and/or
// Origin; a request from another site (a form or script on someone else's
// page) is refused. Requests with neither header (curl, server-to-server) are
// not a cross-site browser request and fall through to the route's own checks.
export function crossSite(headers: Headers, url: string): boolean {
  const site = headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return true;
  const from = headers.get("origin");
  if (from === null) return false;
  try { return from !== new URL(url).origin; } catch { return true; }
}

// Spam trap: the public forms carry a hidden "website" field people never see.
// A bot that fills every field trips it; the route answers OK and stores nothing.
export const HONEYPOT = "website";
export function trapped(body: unknown): boolean {
  if (!body || typeof body !== "object") return false;
  const v = (body as Record<string, unknown>)[HONEYPOT];
  return typeof v === "string" && v.trim() !== "";
}

// SQLSTATE raised by the database throttle on the public forms (migration 0006).
export const THROTTLED = "LD429";
