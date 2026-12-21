# Uptime monitor

`.github/workflows/uptime.yml` checks `GET /api/health` every hour (at :17) with `npm run uptime`.
It is read-only, uses no secrets beyond GitHub's built-in token, and costs nothing inside GitHub's free
Actions minutes (about 720 one-minute runs a month).

- **Down** means no answer in 15 seconds, anything other than HTTP 200 with `ok: true` and `db: "ok"`,
  or the wrong environment (a staging build answering on the production URL). It retries once after
  60 seconds before calling the site down.
- **Alert:** on the first failed check it opens one GitHub issue labeled `uptime`; GitHub emails everyone
  watching the repository. It stays quiet while the site is still down and closes the issue, with the
  recovery time, when the site is back.

## Turning it on (after the first production deploy and DNS)

Scheduled workflows run only from `main`, so it starts with the launch merge. It stays idle until these
repository variables are set (GitHub → Settings → Secrets and variables → Actions → Variables):

- `UPTIME_URL` = `https://lendability.app`
- `UPTIME_ENV` = `production`

Then run it once by hand (Actions → uptime → Run workflow) and confirm a green run. Sunny should
**watch** the repository (Watch → All activity, or Custom → Issues) so the alert email reaches her.

## When an alert arrives

1. Open https://lendability.app/api/health. `db: "down"` points at Supabase (status page, then the
   lendability-prod logs); no answer or a 5xx page points at Vercel (latest production deployment and runtime logs).
2. If the last production deploy caused it, roll back as in `docs/launch-release.md` (promote the previous deployment).
3. Run `npm run smoke -- https://lendability.app --prod` once it is back. The issue closes itself on the next hourly check.

Run it by hand any time: `npm run uptime -- https://lendability.app --env production`.
