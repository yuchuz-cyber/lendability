-- Public form guards (security review pass 3).
-- The waitlist and support_tickets tables accept inserts from anonymous visitors,
-- so the database enforces the same rules as the API routes: a row written
-- straight through the Supabase API gets no more leeway than one sent by the form.

-- Waitlist: two-letter state code and a known loan type, or nothing.
alter table public.waitlist
  add constraint waitlist_state_code check (state is null or state ~ '^[A-Z]{2}$'),
  add constraint waitlist_loan_type check (loan_type is null or loan_type in ('flip', 'dscr', 'ground', 'unsure'));

-- Support tickets: replace anything shaped like a date of birth (years 1900-2015),
-- a Social Security number or an account number with [removed] before storing.
-- Mirrors lib/ticketscrub.ts.
create or replace function public.scrub_support_ticket() returns trigger
language plpgsql set search_path = '' as $$
declare
  yr constant text := '(?:19\d{2}|200\d|201[0-5])';
  m text := new.message;
begin
  m := regexp_replace(m, '\y(?:0?[1-9]|1[0-2])[/.-](?:0?[1-9]|[12]\d|3[01])[/.-]' || yr || '\y', '[removed]', 'g');
  m := regexp_replace(m, '\y' || yr || '-(?:0?[1-9]|1[0-2])-(?:0?[1-9]|[12]\d|3[01])\y', '[removed]', 'g');
  m := regexp_replace(m, '\y(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{1,2}(?:st|nd|rd|th)?,?\s+' || yr || '\y', '[removed]', 'gi');
  m := regexp_replace(m, '\y\d{3}[-\s]?\d{2}[-\s]?\d{4}\y', '[removed]', 'g');
  m := regexp_replace(m, '\y\d(?:[-\s]?\d){7,18}\y', '[removed]', 'g');
  new.message := m;
  return new;
end;
$$;

create trigger support_tickets_scrub before insert or update of message on public.support_tickets
  for each row execute function public.scrub_support_ticket();

-- Trigger functions run only from triggers; nobody may call them through the API.
revoke execute on function public.scrub_support_ticket() from public, anon, authenticated;
