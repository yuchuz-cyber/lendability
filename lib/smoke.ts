// Launch smoke test: read-only checks against a deployed site (staging now,
// production after the first deploy). Nothing here writes data: the only POST
// is a cross-site one that every guarded route must refuse before reading it.
// Pure checks live here so tests can run them on recorded responses.

export type Res = { status: number; headers: Headers; body: string; location?: string | null };
export type Check = { name: string; ok: boolean; detail: string };
export type Fetcher = (path: string, init?: RequestInit) => Promise<Res>;

export const PUBLIC_PAGES = ["/", "/help", "/terms", "/privacy", "/disclosures", "/security", "/contact", "/login", "/signup"];

const REQUIRED_HEADERS: Record<string, (v: string) => boolean> = {
  "strict-transport-security": (v) => /max-age=\d{7,}/.test(v),
  "x-content-type-options": (v) => v.toLowerCase() === "nosniff",
  "x-frame-options": (v) => v.toUpperCase() === "DENY",
  "referrer-policy": (v) => v.length > 0,
  "content-security-policy": (v) => /default-src 'self'/.test(v) && /frame-ancestors 'none'/.test(v) && !/unsafe-eval/.test(v)
};

export function checkHeaders(path: string, r: Res): Check {
  const bad = Object.entries(REQUIRED_HEADERS).filter(([k, ok]) => !ok(r.headers.get(k) ?? "")).map(([k]) => k);
  if (r.headers.get("x-powered-by")) bad.push("x-powered-by present");
  return { name: `headers ${path}`, ok: bad.length === 0, detail: bad.length ? `missing or weak: ${bad.join(", ")}` : "all security headers present" };
}

export function checkPage(path: string, r: Res): Check {
  return { name: `page ${path}`, ok: r.status === 200, detail: `HTTP ${r.status}` };
}

// Staging must tell search engines to stay away; production must not.
export function checkRobots(r: Res, prod: boolean): Check {
  const tag = (r.headers.get("x-robots-tag") ?? "").toLowerCase();
  const noindex = tag.includes("noindex");
  return { name: "search indexing", ok: prod ? !noindex : noindex, detail: prod ? (noindex ? "production says noindex" : "indexable") : (noindex ? "noindex on staging" : "staging is indexable") };
}

export function checkHealth(r: Res, prod: boolean): Check {
  let j: { ok?: boolean; env?: string; db?: string; commit?: string } = {};
  try { j = JSON.parse(r.body); } catch { /* reported below */ }
  const envOk = prod ? j.env === "production" : j.env !== "production";
  const ok = r.status === 200 && j.ok === true && j.db === "ok" && envOk && r.headers.get("cache-control")?.includes("no-store") === true;
  return { name: "health", ok, detail: `HTTP ${r.status}, env ${j.env ?? "?"}, db ${j.db ?? "?"}, commit ${j.commit ?? "?"}` };
}

export function checkSignedOutRedirect(r: Res): Check {
  const loc = r.location ?? r.headers.get("location") ?? "";
  const ok = r.status >= 300 && r.status < 400 && /\/login/.test(loc);
  return { name: "workspace needs sign-in", ok, detail: ok ? `redirects to ${loc}` : `HTTP ${r.status} ${loc}` };
}

export function checkCrossSiteRefused(path: string, r: Res): Check {
  return { name: `cross-site POST ${path}`, ok: r.status === 403, detail: `HTTP ${r.status}` };
}

export const CROSS_SITE_ROUTES = ["/api/waitlist", "/api/support", "/api/advisor", "/api/client-error"];

export async function runSmoke(fetcher: Fetcher, prod: boolean): Promise<Check[]> {
  const out: Check[] = [];
  for (const p of PUBLIC_PAGES) {
    const r = await fetcher(p);
    out.push(checkPage(p, r));
    if (p === "/") { out.push(checkHeaders(p, r)); out.push(checkRobots(r, prod)); }
  }
  out.push(checkHeaders("/login", await fetcher("/login")));
  out.push(checkHealth(await fetcher("/api/health"), prod));
  out.push(checkSignedOutRedirect(await fetcher("/app", { redirect: "manual" })));
  for (const p of CROSS_SITE_ROUTES) {
    const r = await fetcher(p, { method: "POST", headers: { origin: "https://smoke-test.invalid", "content-type": "application/json" }, body: "{}" });
    out.push(checkCrossSiteRefused(p, r));
  }
  return out;
}

export function summary(checks: Check[]): string {
  const failed = checks.filter((c) => !c.ok);
  const lines = checks.map((c) => `${c.ok ? "PASS" : "FAIL"}  ${c.name}: ${c.detail}`);
  return [...lines, "", `${checks.length - failed.length}/${checks.length} passed`].join("\n");
}
