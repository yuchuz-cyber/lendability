---
title: How we protect your data
summary: Encryption, private storage, on-device redaction and what we do if something goes wrong.
---
# How we protect your data

Lendability holds the kind of information lenders ask for, so we treat it the way a financial institution should. We follow a written information security program modeled on the FTC Safeguards Rule, owned by a named security lead and reviewed at least once a year.

## We collect less to begin with

- **No credit pulls.** We never request your credit report from a bureau.
- **Sensitive numbers are removed before upload.** When you upload a credit report, your Social Security number, date of birth and account numbers are found and blacked out on your own device, the pages are flattened to images so nothing is hidden underneath, and you approve every page before it is saved. [How it works](/help/credit-report)
- **Support messages are scrubbed.** Our contact form removes anything shaped like a Social Security or account number before storing your message.

## Your data is locked to your account

- **Encryption** in transit (TLS 1.2 or higher, with HTTP Strict Transport Security) and at rest (AES-256) for the database, backups and document storage.
- **Database access rules** (row-level security) on every table: each account can read and change only its own records, enforced by the database itself, not just the app.
- **Private document vault.** Files are stored under your account's private folder. Download links expire after 60 seconds.
- **Plan and billing fields** can only be changed by our servers, never from a browser.

## Access is limited and logged

- Only the people who need access to run the service have it, with multi-factor authentication on every administrative account.
- Server secrets (such as the AI provider key) never reach your browser.
- Uploads, deletions and AI use are recorded in an activity log, and AI use is rate-limited per account.

## We test and watch

- Staging and production run on separate infrastructure. Test data stays on staging.
- Dependencies are scanned for known vulnerabilities, and we run vulnerability scans at least every six months and a penetration test at least once a year.
- Our hosting and database providers maintain independent security certifications (SOC 2 Type II).

## If something goes wrong

We have a written incident response plan. If your information is involved in a security incident, we will tell you promptly and as required by law, and we report qualifying incidents to the Federal Trade Commission as the Safeguards Rule requires.

## You can help

- Use a unique password of at least 10 characters, or sign in with an email link.
- Never put Social Security, account or card numbers into notes, the advisor or support messages.
- Review every redacted page before you save it.

Found a security problem? Email support@lendability.app with "Security" in the subject. We appreciate responsible disclosure and will respond within two business days.
