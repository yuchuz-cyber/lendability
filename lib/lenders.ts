// Published lender programs: database row <-> workspace engine shape.
// Rows live in public.lender_programs (readable by anyone, written only by the service role).

export type ProgramRow = {
  lender: string;
  program: string;
  product: string;
  rate: number | string | null;
  rate_text: string;
  points_text: string;
  leverage_text: string;
  min_fico: number | null;
  min_loan: number | string | null;
  max_loan: number | string | null;
  speed_text: string;
  note: string;
  source_url: string;
  as_of: string; // yyyy-mm-dd
  sort_order?: number | null;
};

export type EngineProgram = {
  lender: string; program: string; product: string;
  rate: number | null; rateText: string; pts: string; lev: string;
  fico: number | null; min: number | null; max: number | null;
  speed: string; note: string; url: string; asOf: string;
};

const PRODUCTS = new Set(["flip", "dscr", "ground"]);

const toNum = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
};

/** "2026-11-24" -> "November 24, 2026". Returns "" for anything that is not a real calendar date. */
export function formatAsOf(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  if (!m) return "";
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return "";
  return d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
}

/** Map database rows to the engine's shape. Drops rows that are unusable (unknown product, no date, non-https link). */
export function toEnginePrograms(rows: ProgramRow[] | null | undefined): EngineProgram[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter(r => r && PRODUCTS.has(r.product) && formatAsOf(r.as_of) && /^https:\/\//.test(r.source_url || "") && r.lender && r.program)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    .map(r => ({
      lender: r.lender, program: r.program, product: r.product,
      rate: toNum(r.rate), rateText: r.rate_text || "Not published",
      pts: r.points_text || "Not published", lev: r.leverage_text || "Not captured",
      fico: toNum(r.min_fico), min: toNum(r.min_loan), max: toNum(r.max_loan),
      speed: r.speed_text || "Not published", note: r.note || "", url: r.source_url,
      asOf: formatAsOf(r.as_of)
    }));
}
