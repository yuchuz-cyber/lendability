// Where to send someone after sign-in. The "next" value comes from the URL,
// so anyone can craft it: only a path on this site is accepted. A plain
// startsWith("/") check is not enough, because browsers and the URL parser
// read "/\evil.com" and "/<tab>/evil.com" as "//evil.com", another site.
// The value is resolved against a fixed origin and kept only if it stays there;
// backslashes and control characters are refused outright.
const BASE = "https://same-origin.invalid";

export function safeNext(raw: string | null | undefined, fallback = "/app", allowedPrefixes: string[] = ["/"]): string {
  if (!raw || typeof raw !== "string") return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//")) return fallback;
  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000-\u001f\u007f]/.test(raw)) return fallback;
  let u: URL;
  try { u = new URL(raw, BASE); } catch { return fallback; }
  if (u.origin !== BASE) return fallback;
  const path = u.pathname + u.search + u.hash;
  const ok = allowedPrefixes.some((p) => p === "/" || u.pathname === p || u.pathname.startsWith(p.endsWith("/") ? p : p + "/"));
  return ok ? path : fallback;
}
