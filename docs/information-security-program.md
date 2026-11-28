# Lendability LLC: Written Information Security Program

**Version 1.0 · Adopted [date of adoption] · Next review: December 2027**
**Owner (Qualified Individual): Sunny Yang, Managing Member**

This program describes how Lendability LLC protects customer information. It is written to meet the FTC Standards for Safeguarding Customer Information (16 CFR Part 314, the "Safeguards Rule"), which counsel should confirm applies to Lendability, and to support state data-security and breach-notification laws. Where this program says "must," it is a requirement for everyone who works on Lendability, including contractors and AI agents acting for the company.

---

## 1. Purpose and scope

**Purpose.** Protect the security, confidentiality and integrity of customer information; guard against foreseeable threats; and prevent unauthorized access or use that could harm customers.

**Scope.** All customer information Lendability collects, stores, processes or transmits, in any form, and every system, vendor and person that touches it. This includes the production and staging applications, the Supabase database and document storage, Vercel hosting, the AI provider, email, the support inbox, code repositories, laptops and phones used for company work, and paper records.

**Customer information** means any nonpublic personal information about a user, including name, email, investor profile, self-reported credit data, property and deal data, uploaded documents (including redacted credit reports), support messages and AI conversations.

## 2. Qualified Individual

Sunny Yang is the Qualified Individual responsible for overseeing, implementing and enforcing this program. Duties:

- maintain this document and the risk assessment;
- approve access to production systems and vendors;
- lead incident response;
- report to the members at least once a year (section 13); and
- delegate tasks in writing (including to contractors or AI agents) while keeping responsibility.

## 3. Data inventory and classification

| Class | Examples | Where it lives | Rules |
| --- | --- | --- | --- |
| **Restricted** | Redacted credit reports, uploaded loan documents | Supabase Storage, private `documents` bucket, folder per user | Encrypted at rest; owner-only access policies; 60-second signed links; never sent to the AI provider; never in logs or email |
| **Confidential** | Profiles, workspace (deal, financial statement, track record), support tickets, AI conversations | Supabase Postgres with row-level security | Encrypted at rest; owner-only access; minimum necessary sent to AI provider |
| **Internal** | Activity logs, waitlist emails, analytics | Supabase Postgres; hosting logs | Service-role access only |
| **Prohibited** | Full Social Security numbers, dates of birth, bank or card account numbers, government ID images, passwords | Must not be stored | Redacted on device before upload; scrubbed from support messages; never requested by staff |

Lendability does not pull consumer credit reports and does not hold a credit bureau account. Adding any bureau integration requires a new risk assessment, counsel sign-off and an update to this program.

## 4. Risk assessment

A written risk assessment is completed before launch and at least yearly, and whenever a major system, vendor or data type changes. It lists each foreseeable internal and external risk, its likelihood and impact, the controls in place and any gaps with an owner and due date.

**Initial risk register (December 2026)**

| Risk | Control | Residual |
| --- | --- | --- |
| A user can read another user's data | Row-level security on every table; storage policies keyed to user id; automated access-rule tests before each release | Low |
| Sensitive numbers in an uploaded credit report | On-device detection and black boxes; page flattening to images; mandatory page-by-page user confirmation; self-attested label for scans | Medium (detection can miss formats); monitor support reports |
| Stolen admin credentials | MFA on Supabase, Vercel, GitHub, Google Workspace, Stripe, AI provider; unique passwords in a password manager | Low |
| Leaked API keys | Secrets only in Vercel encrypted environment variables; never in code or the browser; rotation on suspicion and yearly | Low |
| AI provider exposure | Only minimum workspace summary sent; no documents; provider terms exclude training on API data | Low |
| Vulnerable dependency | Automated dependency alerts; patch critical issues within 7 days | Medium |
| Staging data leaks to production or vice versa | Separate Supabase projects and keys; staging banner; test data only on staging | Low |
| Lost or stolen laptop or phone | Full-disk encryption, screen lock, OS updates, no customer files saved locally | Low |
| Phishing of the owner | MFA, password manager autofill only on real domains, verify any payment or access request by a second channel | Medium |
| Abuse of the AI advisor (cost or prompt injection) | Per-user daily limit; system rules treat user content as data; activity logging | Low |

## 5. Access controls

- **Least privilege.** Each person or agent gets only the access their task needs, approved by the Qualified Individual and recorded in the access register (section 14).
- **Customers** can access only their own records, enforced by Postgres row-level security and storage policies, not by application code alone. Plan, trial and billing fields are writable only with the service role.
- **Administrators** use named accounts (no shared logins) with multi-factor authentication on every system listed in section 3.
- **Service-role keys** are used only in server-side code and administrative tasks, never in the browser.
- **Reviews.** Access is reviewed every quarter and removed the same day a person or vendor no longer needs it.

## 6. Encryption

- **In transit:** TLS 1.2+ for all traffic; HTTP Strict Transport Security enabled; no plain HTTP endpoints.
- **At rest:** AES-256 encryption provided by the database and storage platform for the database, backups and files.
- **Secrets:** stored as encrypted environment variables in the hosting platform; never committed to source control.

## 7. Secure development and change management

- Code lives in a private repository. Changes go to the staging site first, then production.
- Before each production release: automated tests pass (including redaction tests and row-level security tests), dependencies have no known critical vulnerabilities, and the change is reviewed.
- Database changes are made only through versioned migration files.
- AI agents that write code work on branches and deploy to staging only. Production deploys require human approval.
- Security headers (HSTS, no framing, no content-type sniffing, strict referrer policy) are set on every response.

## 8. Data retention and disposal

- Customer information is kept only while needed to serve the customer.
- Account deletion requests are completed within 30 days; deleted records leave backups as backups expire.
- Customer information is disposed of no later than **two years after the last date it was used** to provide the service, unless required for a legitimate business purpose or by law, or impractical to remove because of how it is maintained.
- Support tickets are deleted after two years; security logs after one year.
- The retention schedule is reviewed every year.

## 9. Monitoring and logging

- The application records security-relevant events (uploads, deletions, AI use) in the `activity_log` table.
- Hosting and database platforms keep access and error logs; the Qualified Individual reviews alerts weekly and audit logs monthly.
- Unusual activity (spikes in AI calls, failed logins, storage errors) is investigated within one business day.

## 10. Testing

- **Continuous:** dependency vulnerability alerts and automated tests on every change.
- **Every six months:** a vulnerability assessment of the production application and infrastructure.
- **Every year:** a penetration test by a qualified independent tester, starting within 90 days of launch.
- Findings are tracked to closure with an owner and due date.

## 11. People and training

- Everyone with access completes security awareness training at onboarding and yearly, covering phishing, password and MFA use, handling of restricted data, and incident reporting.
- Contractors sign a confidentiality agreement before receiving access.
- Staff and contractors must never ask a customer for a Social Security number, date of birth, account number or password.

## 12. Service provider oversight

Vendors are selected for their ability to safeguard customer information, bound by contract to do so, and reviewed yearly (security certifications, incidents, terms).

| Vendor | Purpose | Data | Assurance |
| --- | --- | --- | --- |
| Supabase | Database, authentication, file storage | Confidential, Restricted | SOC 2 Type II; review yearly |
| Vercel | Hosting | Confidential (in transit), logs | SOC 2 Type II; review yearly |
| Anthropic | AI advisor and writing help | Minimum workspace summary and questions | Commercial terms exclude training on inputs; review yearly |
| Stripe (when billing opens) | Payments | Name, email; card data held by Stripe only | PCI DSS Level 1 |
| Google Workspace or email host | Support inbox | Support messages | Review yearly |
| GitHub | Source code | No customer data permitted | MFA required |

## 13. Incident response plan

**Goal:** contain fast, protect customers, meet every notice deadline.

1. **Detect and report.** Anyone who suspects an incident reports it to the Qualified Individual immediately (support@lendability.app, subject "Security").
2. **Contain.** Revoke exposed keys and sessions, disable affected accounts or features, preserve logs.
3. **Assess.** Determine what data, how many people and which states are involved, and whether data was encrypted.
4. **Notify.**
   - Affected customers and state regulators as required by each state's breach law.
   - **The FTC**, through its online form, as soon as possible and no later than **30 days** after discovery, for any notification event involving the unencrypted information of **500 or more consumers**, as the Safeguards Rule requires.
   - Vendors and law enforcement as appropriate.
5. **Recover.** Fix the cause, restore service, confirm the fix.
6. **Learn.** Write a post-incident review within 14 days; update this program and the risk assessment.

Roles: Qualified Individual leads; outside counsel advises on notices; the developer (or engineering agent under supervision) executes technical containment. Contact details for counsel, Supabase and Vercel support are kept in the access register.

## 14. Records

The Qualified Individual keeps, for at least five years:

- the current and past versions of this program;
- risk assessments;
- the access register (who has access to what, approved when);
- training records;
- vendor reviews;
- test reports; and
- incident reports and post-incident reviews.

## 15. Annual report

At least once a year, the Qualified Individual gives the members of Lendability LLC a written report on: the overall status of this program; compliance with the Safeguards Rule; risk assessment results; risk management decisions; vendor oversight; test results; security events and responses; and recommended changes.

## 16. Pre-launch checklist (December 2026)

- [ ] Counsel confirms which rules apply and reviews this program
- [ ] MFA on Supabase, Vercel, GitHub, Google Workspace and the AI provider account
- [ ] Separate staging and production Supabase projects and keys
- [ ] Row-level security tests pass on production schema
- [ ] Redaction tests pass; sample reports from all three bureaus checked by hand
- [ ] Secrets only in Vercel environment variables
- [ ] Access register started
- [ ] Incident contacts listed
- [ ] Penetration test scheduled within 90 days of launch

---
*Prepared for review by counsel. This document is a template program, not legal advice.*
