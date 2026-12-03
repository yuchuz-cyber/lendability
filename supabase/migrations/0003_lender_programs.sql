-- Published lender programs, moved out of the app bundle into the database.
-- Anyone may read them (they are public lender terms); only the service role writes,
-- which is how the weekly refresh agent will update rows and their as_of dates.
create table public.lender_programs (
  id bigint generated always as identity primary key,
  lender text not null,
  program text not null,
  product text not null check (product in ('flip', 'dscr', 'ground')),
  rate numeric(6,3),
  rate_text text not null default 'Not published',
  points_text text not null default 'Not published',
  leverage_text text not null default 'Not captured',
  min_fico integer,
  min_loan numeric(12,0),
  max_loan numeric(12,0),
  speed_text text not null default 'Not published',
  note text not null default '',
  source_url text not null check (source_url like 'https://%'),
  as_of date not null,
  active boolean not null default true,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now(),
  unique (lender, program)
);

alter table public.lender_programs enable row level security;
create policy "lender programs: anyone reads active" on public.lender_programs
  for select to anon, authenticated using (active);
-- No insert, update or delete policies: writes go through the service role only.

create trigger lender_programs_touch before update on public.lender_programs
  for each row execute function public.touch_updated_at();

insert into public.lender_programs
  (lender, program, product, rate, rate_text, points_text, leverage_text, min_fico, min_loan, max_loan, speed_text, note, source_url, as_of, sort_order)
values
  ('Kiavi', 'Fix-and-flip', 'flip', 7.75, 'As low as 7.75%', 'Not published', 'Up to 100% of cost, 80% of ARV', null, 100000, 5000000, 'Terms of 12, 18 or 24 months', 'No hard credit pull or application fee. Third-party reviews report a minimum score of 660 to 680.', 'https://www.kiavi.com/loans/fix-and-flip', '2026-11-24', 1),
  ('Kiavi', 'DSCR rental', 'dscr', 5.75, 'Starting at 5.75% to 6%', 'Not published', 'Not captured', null, null, null, 'Not published', 'The starting rate differs between banners on Kiavi''s own site.', 'https://www.kiavi.com/learn', '2026-11-24', 2),
  ('Lima One Capital', 'Fix and flip', 'flip', null, 'Not published', 'Not published', 'Up to 92.5% of cost, 75% of ARV', null, null, 3000000, 'Close in as few as 10 days', 'Non-recourse option. In-house construction management and servicing.', 'https://www.limaone.com/', '2026-11-24', 3),
  ('Lima One Capital', 'New construction', 'ground', null, 'Not published', 'Not published', 'Up to 90% of cost (third-party listing)', null, null, null, 'Not published', 'Leverage figure comes from a third-party lender directory, not Lima One''s site.', 'https://www.limaone.com/', '2026-11-24', 4),
  ('RCN Capital', 'Fix and flip (ARV program)', 'flip', 10.24, 'Starting at 10.24%', 'Not published', '85% of purchase, 100% of rehab, up to 70% of ARV', 620, 50000, 7500000, '12-month term', 'Experience is not required but affects pricing and leverage. Other RCN pages show a 660 minimum.', 'https://rcncapital.com/loan-programs', '2026-11-24', 5),
  ('RCN Capital', 'Long-term rental (DSCR)', 'dscr', 5.5, 'Starting at 5.50% to 6.99%', 'Not published', 'Up to 80% of value at 740+', 660, 55000, 2000000, '30-year term', 'RCN''s own pages show different starting rates and minimum scores (660 or 680). Prepayment penalty adjustable up to 5 years.', 'https://rcncapital.com/loan-programs', '2026-11-24', 6),
  ('RCN Capital', 'New construction', 'ground', 10.99, 'Starting at 10.99%', 'Not published', 'Not captured', null, 100000, 2000000, '12 to 24 months', 'Non-owner-occupied single-family, condos and townhomes.', 'https://rcncapital.com/loan-programs', '2026-11-24', 7),
  ('Easy Street Capital', 'EasyFix fix and flip', 'flip', 9.9, 'Starting at 9.9% to 11.9%', 'Not published', 'High leverage; figure not published on home page', null, null, null, 'Can close in 48 hours', 'No appraisal required.', 'https://easystreetcap.com/', '2026-11-24', 8),
  ('Easy Street Capital', 'EasyRent DSCR', 'dscr', 5.75, 'Starting at 5.75%', 'Not published', 'Not captured', null, 75000, 3500000, 'Not published', 'Nationwide except North Dakota and South Dakota. Portfolio loans up to $5M.', 'https://easystreetcap.com/', '2026-11-24', 9),
  ('Visio Lending', 'DSCR rental', 'dscr', null, 'Not posted', 'Not published', 'Up to 80% of value; 85% on purchases advertised', 680, null, null, '45-day free rate lock', 'No-prepayment-penalty option. 30-year fixed, ARMs and 10-year interest-only.', 'https://visiolending.com/dscr', '2026-11-24', 10),
  ('Dominion Financial', 'Fix and flip', 'flip', null, 'Not published', 'Option for no upfront points', 'Up to 100% of cost', null, null, null, 'Closings in as little as 48 hours', 'No appraisal required. 24-hour draw funding.', 'https://dominionfinancialservices.com/', '2026-11-24', 11),
  ('Dominion Financial', 'DSCR rental', 'dscr', null, 'Not published', 'Not published', 'Not captured', null, null, null, 'Not published', '30-year fixed with a no-prepayment-penalty option and a price-beat guarantee.', 'https://dominionfinancialservices.com/', '2026-11-24', 12),
  ('New Silver', 'Fix and flip', 'flip', 8.5, '8.5% to 11%', '1 to 1.75 points', 'Up to 100% of construction', 650, 100000, 5000000, 'As little as 5 days with an expedited appraisal', '650 minimum with two completed projects; 700 with one. Soft credit pull only.', 'https://newsilver.com/fix-and-flip-loans/', '2026-11-24', 13),
  ('New Silver', 'Ground-up construction', 'ground', 10, '10% to 13.25%', 'From 1.375 points', 'Up to 90% of cost, 100% of construction', 650, 100000, 5000000, 'As little as 5 days with an expedited appraisal', 'Prior heavy-rehab experience required, or add an experienced co-borrower.', 'https://newsilver.com/fix-and-flip-loans/', '2026-11-24', 14),
  ('New Silver', 'Rent (30-year)', 'dscr', null, 'Not captured', 'Not captured', 'Not captured', 660, 150000, 3000000, 'Two to four weeks', 'Includes short-term and vacation rentals.', 'https://newsilver.com/fix-and-flip-loans/', '2026-11-24', 15);
