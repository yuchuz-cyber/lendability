export const APP_ENV = process.env.NEXT_PUBLIC_APP_ENV || "staging";
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
export const SUPPORT_EMAIL = "support@lendability.app";
// Test site: pricing is hidden everywhere public. Set to true when paid plans are announced.
export const SHOW_PRICING = false;
export const TERMS_VERSION = "2026-12-31";
export const supabaseConfigured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
export const PLANS = [
  { id: "starter", name: "Starter", price: 49, per: "month", feats: ["Lendability score and red flags", "Credit report upload with automatic redaction", "Learn library", "Advisor"] },
  { id: "pro", name: "Pro", price: 99, per: "month", feats: ["Everything in Starter", "Unlimited lender-ready documents", "Lender search and fit", "Quote decoder"] },
  { id: "operator", name: "Operator", price: 199, per: "month", feats: ["Everything in Pro", "My loan: stages and conditions", "Closing watch and cost of delay", "AI condition reader"] },
  { id: "file", name: "Per file", price: 199, per: "loan file", feats: ["One complete lender package", "Lender search and quote decoder", "No subscription"] }
];
