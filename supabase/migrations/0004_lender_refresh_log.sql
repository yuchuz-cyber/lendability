-- Weekly lender refresh agent: when each program was last checked, and a log of every check.
-- as_of stays "terms confirmed as of"; checked_at records the last attempt, even when a page was unreachable.
alter table public.lender_programs add column checked_at timestamptz;

create table public.lender_program_checks (
  id bigint generated always as identity primary key,
  checked_at timestamptz not null default now(),
  lender text not null,
  program text not null,
  source_url text not null check (source_url like 'https://%'),
  outcome text not null check (outcome in ('unchanged', 'updated', 'unreachable', 'needs_review')),
  changes jsonb not null default '{}'::jsonb, -- {"field": {"old": ..., "new": ...}}
  note text not null default ''
);

create index lender_program_checks_program_idx on public.lender_program_checks (lender, program, checked_at desc);

-- Internal log: RLS on, no policies, so only the service role (and the database owner) can read or write it.
alter table public.lender_program_checks enable row level security;
revoke all on public.lender_program_checks from anon, authenticated;
