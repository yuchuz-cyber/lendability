// Plan-based access. One place decides what each plan unlocks, so the app,
// the API routes and (later) the Stripe webhook all agree.
//
// Billing is OFF until Stripe is verified and BILLING_ENABLED=true is set in
// Vercel. While it is off, every signed-in account gets every feature, which
// matches the soft-launch promise: a free trial of everything, no card on file.

export type Plan = "trial" | "starter" | "pro" | "operator" | "file" | "canceled";
export type Feature =
  | "score" | "credit_report" | "learn" | "advisor"
  | "documents" | "lenders" | "quote_decoder"
  | "loan_tracker" | "closing_watch" | "condition_reader";

export const ALL_FEATURES: Feature[] = [
  "score", "credit_report", "learn", "advisor",
  "documents", "lenders", "quote_decoder",
  "loan_tracker", "closing_watch", "condition_reader"
];

const STARTER: Feature[] = ["score", "credit_report", "learn", "advisor"];
const PRO: Feature[] = [...STARTER, "documents", "lenders", "quote_decoder"];
const OPERATOR: Feature[] = [...PRO, "loan_tracker", "closing_watch", "condition_reader"];
// Per file: one lender package, lender search and quote decoder (help/plans.md).
// Whether it also includes the score and advisor is an open product question for Sunny.
const FILE: Feature[] = ["documents", "lenders", "quote_decoder"];

export const PLAN_FEATURES: Record<Plan, Feature[]> = {
  trial: ALL_FEATURES,
  starter: STARTER,
  pro: PRO,
  operator: OPERATOR,
  file: FILE,
  canceled: []
};

// The cheapest plan that includes a feature, for "Upgrade to ..." prompts.
export function cheapestPlanFor(feature: Feature): "starter" | "pro" | "operator" {
  if (STARTER.includes(feature)) return "starter";
  if (PRO.includes(feature)) return "pro";
  return "operator";
}

export function isPlan(v: unknown): v is Plan {
  return typeof v === "string" && v in PLAN_FEATURES;
}

export function billingEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.BILLING_ENABLED === "true";
}

export type Access = {
  plan: Plan;
  billing: boolean;
  trialActive: boolean;
  features: Feature[];
};

export function accessFor(
  profile: { plan?: string | null; trial_ends_at?: string | null } | null | undefined,
  opts: { now?: Date; billing?: boolean } = {}
): Access {
  const now = opts.now ?? new Date();
  const billing = opts.billing ?? billingEnabled();
  const plan: Plan = isPlan(profile?.plan) ? profile!.plan as Plan : "trial";
  const ends = profile?.trial_ends_at ? Date.parse(profile.trial_ends_at) : NaN;
  const inTrial = Number.isFinite(ends) && ends > now.getTime();
  const trialActive = plan === "trial" && inTrial;
  if (!billing) return { plan, billing, trialActive, features: ALL_FEATURES };
  if (plan === "trial") return { plan, billing, trialActive, features: trialActive ? ALL_FEATURES : [] };
  // Choosing a plan early never takes away what is left of the trial of everything.
  if (plan !== "canceled" && inTrial) return { plan, billing, trialActive: false, features: ALL_FEATURES };
  return { plan, billing, trialActive: false, features: PLAN_FEATURES[plan] };
}

export function can(access: Access, feature: Feature): boolean {
  return access.features.includes(feature);
}
