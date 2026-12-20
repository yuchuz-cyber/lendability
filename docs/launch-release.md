# Launch build: first production release

Production deploys happen only with Sunny's written approval. This page is the order of steps once she gives it.

## 1. Before asking for approval
- `npm run release-check -- --prod-applied 0004` must say PASS. It lists every commit going from staging to
  main, the migrations production still needs, and every setting the code reads. It fails if a migration
  already on main was edited, if migration numbers have a gap, or if code reads a setting that isn't listed
  in `lib/release.ts` (so nothing new reaches production unset by accident).
- `npm test` and `npm run build` pass on staging; `npm run smoke -- https://lendability-git-staging-yuchuz-7430.vercel.app` passes.
- `npm run isolation-check -- https://cjpdkkjpjeyygaldosng.supabase.co <staging publishable key>` passes: an
  anonymous visitor sees 0 rows in every private table, only active lender programs, and no files.
- lendability-prod already has 0001 to 0004 (applied Dec 4). Raise `--prod-applied` each time more are applied.

## 2. Production settings (Vercel, Production environment)
Required: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (lendability-prod, set Dec 4),
`NEXT_PUBLIC_APP_ENV=production`, `NEXT_PUBLIC_SITE_URL=https://lendability.app`.
Optional: `ANTHROPIC_API_KEY` (set Dec 4). Leave `BILLING_ENABLED` and `VOICE_ENABLED` unset until Stripe is
verified and the voice advisor is approved; without them every account has every feature and voice is off.

## 3. Release, in this order
1. Merge staging into main (with Sunny's written approval). Vercel builds production from main.
2. Apply the pending migrations to lendability-prod in the order the release check printed, then run the
   Supabase security advisor on prod, then
   `npm run isolation-check -- https://gvkwflghuscxygfnttly.supabase.co <prod publishable key>` (read-only).
3. `npm run smoke -- https://lendability.app --prod` (needs DNS pointed at Vercel and the Supabase prod
   Site URL and Redirect URLs set to https://lendability.app).
4. Record the commit, migrations applied and smoke result in Wrike (Fix beta issues and ship the launch build).

## Rollback
Vercel: promote the previous production deployment. Migrations 0005 and 0006 only add checks and throttles;
they don't change or drop data, so the old build keeps working with them in place.
