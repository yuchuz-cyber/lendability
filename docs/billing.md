# Billing (Stripe)

Built and switched off. Nothing here runs until `BILLING_ENABLED=true` and the three secrets below are set. Until then every account has every feature.

## Pieces
- `lib/billing.ts`: rules, Stripe calls, signature check, webhook handling. `lib/entitlements.ts`: what each plan unlocks.
- `POST /api/billing/checkout` (form field `plan`): opens Stripe Checkout. Someone already subscribed is sent to Manage billing, never to a second subscription.
- `POST /api/billing/portal`: opens the Stripe billing portal (switch plan, update card, cancel).
- `POST /api/stripe/webhook`: checks the signature, then sets `profiles.plan` from Stripe's current subscriptions for that customer. Repeated or out-of-order events are harmless.

## Turning it on (staging first, Stripe test mode)
1. Four products, each with one active price. Set the price's **lookup key** and its **metadata** `plan`:

   | Plan | Price | Lookup key | metadata.plan |
   | --- | --- | --- | --- |
   | Starter | $49 monthly | `lendability_starter` | `starter` |
   | Pro | $99 monthly | `lendability_pro` | `pro` |
   | Operator | $199 monthly | `lendability_operator` | `operator` |
   | Per file | $199 one-time | `lendability_file` | `file` |

   Do not add a trial to the prices. Checkout carries over whatever is left of the account's own 14-day trial.
2. Billing portal settings: allow switching between the three monthly prices, updating cards, and canceling **at the end of the period**. Downgrades at the next renewal, as `content/help/plans.md` says.
3. Webhook endpoint `<site>/api/stripe/webhook`, events `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`, `.updated`, `.deleted`, `.paused`, `.resumed`. If Vercel deployment protection covers staging, Stripe needs a protection-bypass link.
4. Vercel environment variables: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, then `BILLING_ENABLED=true`. Staging accepts only test keys and production only live keys.
5. Test: buy each plan with a Stripe test card, switch plans, cancel, refund. The plan on the Account page should follow within a minute.

## Open questions for Sunny
- Does Per file include the score and the advisor?
- `profiles.plan` holds one plan. Someone who buys Per file, later subscribes and then cancels ends as canceled and loses the file access. If Per file should last, it needs its own record before billing is turned on.
- Refunds don't change the plan by themselves.
