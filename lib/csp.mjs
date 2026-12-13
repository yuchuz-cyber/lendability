// Content-Security-Policy for every page. Plain JS so next.config.mjs can
// import it at build time and the tests can check it.
//
// What it locks down: scripts, styles, fonts, images and connections may come
// only from this site plus the few services the browser really talks to
// (Supabase for sign-in and storage, Google Fonts). No plugins, no framing of
// our pages by other sites, no <base> hijack, and form posts may only go to
// this site or to Stripe's hosted Checkout and billing portal (the Account
// page's forms answer with a 303 redirect there, and form-action covers
// redirects).
//
// 'unsafe-inline' stays on script-src for now: Next.js inlines its hydration
// data and the workspace engine renders buttons with inline handlers. Moving
// to nonces is a post-launch job; the other directives still stop data being
// sent to, or code loaded from, any other origin.

const STRIPE_FORMS = ["https://checkout.stripe.com", "https://billing.stripe.com"];
const FONT_CSS = "https://fonts.googleapis.com";
const FONT_FILES = "https://fonts.gstatic.com";
// Vercel's preview toolbar on staging deployments; never on production.
const VERCEL_LIVE = "https://vercel.live";

function supabaseOrigins(supabaseUrl) {
  if (!supabaseUrl) return [];
  try {
    const u = new URL(supabaseUrl);
    return [u.origin, `wss://${u.host}`];
  } catch {
    return [];
  }
}

/** @param {{ supabaseUrl?: string, appEnv?: string }} opts */
export function cspDirectives({ supabaseUrl, appEnv } = {}) {
  const preview = appEnv !== "production";
  const sb = supabaseOrigins(supabaseUrl);
  const live = preview ? [VERCEL_LIVE] : [];
  return {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", ...live],
    "style-src": ["'self'", "'unsafe-inline'", FONT_CSS, ...live],
    "font-src": ["'self'", "data:", FONT_FILES, ...live, ...(preview ? ["https://assets.vercel.com"] : [])],
    "img-src": ["'self'", "data:", "blob:", ...sb.slice(0, 1), ...live, ...(preview ? ["https://vercel.com"] : [])],
    "media-src": ["'self'", "blob:"],
    "connect-src": ["'self'", ...sb, ...live, ...(preview ? ["wss://ws-us3.pusher.com"] : [])],
    "worker-src": ["'self'", "blob:"],
    "frame-src": preview ? [VERCEL_LIVE] : ["'none'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'", ...STRIPE_FORMS],
    "frame-ancestors": ["'none'"],
    "upgrade-insecure-requests": []
  };
}

export function buildCsp(opts) {
  return Object.entries(cspDirectives(opts))
    .map(([k, v]) => (v.length ? `${k} ${v.join(" ")}` : k))
    .join("; ");
}
