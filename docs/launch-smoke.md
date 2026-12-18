# Launch smoke test and health check

`GET /api/health` answers `{ ok, env, commit, db }`: 200 when the database answers a
public read of `lender_programs`, 503 otherwise. No user data, no secrets, never cached.
Point any uptime monitor at it once production is live.

`npm run smoke -- <site URL> [--prod]` runs read-only checks against a deployed site:

- every public page returns 200 (home, help, terms, privacy, disclosures, security, contact, login, sign-up)
- security headers on `/` and `/login` (HSTS, CSP without eval, nosniff, frame DENY, referrer policy, no x-powered-by)
- staging says `noindex`; production must not
- `/api/health` is OK, reports the right environment and is not cached
- signed-out `/app` redirects to `/login`
- cross-site POSTs to waitlist, support, advisor and client-error are refused with 403 before any data is read

It writes nothing. Exit code 1 means a check failed.

## When to run

1. On staging after each merge: `npm run smoke -- https://lendability-git-staging-yuchuz-7430.vercel.app`
2. Right after the first production deploy (Gate 4) and after every launch build:
   `npm run smoke -- https://lendability.app --prod`
3. Before Gate 5 (go / no-go), with the result attached to the security review task in Wrike.
