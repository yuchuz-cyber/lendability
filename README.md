# Lendability

Borrower-side loan readiness for real estate investors: score, documents, lender fit and loan tracking for fix-and-flip, ground-up and DSCR loans. Owned by Lendability LLC.

## Stack
- Next.js 15 (App Router) on Vercel. Preview deployments = **staging**; production deployment = **production**.
- Supabase: Postgres with row-level security, email/password, magic-link and Google auth, private `documents` storage bucket. **Separate projects** for staging and production.
- Claude API for the advisor (`/api/advisor`, server-side key only).
- The workspace UI is the original prototype engine (`public/engine/workspace.js`), mounted in `/app` and saved per user to `workspaces.state`.

## Environments
| | Staging | Production |
| --- | --- | --- |
| Vercel target | Preview | Production |
| Domain | staging.lendability.app | lendability.app |
| Supabase project | lendability-staging | lendability-prod |
| `NEXT_PUBLIC_APP_ENV` | staging (banner, no indexing) | production |

## Setup
1. Create both Supabase projects in the **Lendability LLC** organization.
2. Run `supabase/migrations/0001_init.sql` on each (SQL editor or `supabase db push`).
3. Auth settings: Site URL = environment domain; redirect URLs = `<domain>/auth/callback`; enable Google provider when OAuth credentials exist; set the sender to support@lendability.app with a custom SMTP provider.
4. Vercel environment variables (see `.env.example`), with preview values pointing at staging and production values at production.
5. `npm install && npm run build`.

## Tests
`npm test` runs the redaction, document export, lender, plan, billing and access-rule tests. `supabase/checks/rls_isolation.sql` is a read-only check that a stranger and an anonymous visitor see no one else's data (run on staging, expect all zeros). `npm audit` must report 0 vulnerabilities.

## Credit reports
No credit bureau integration. Users upload their own report; `lib/redact.ts` finds SSNs, dates of birth and account numbers in the browser, blacks them out, flattens pages to images and uploads only the redacted PDF after page-by-page confirmation. Scans without a text layer require the user to attest they redacted the file.

## Policies
- Public: `content/legal/` (terms, privacy, disclosures, security). Help center: `content/help/`.
- Internal: `docs/information-security-program.md`.
All legal text needs counsel review before production launch.
