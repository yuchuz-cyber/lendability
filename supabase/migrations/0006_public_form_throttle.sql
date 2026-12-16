-- Public form throttle (security review pass 4).
-- The waitlist and support_tickets tables accept inserts from anonymous visitors,
-- including straight through the Supabase API with the publishable key. Without a
-- cap, a script could fill either table with junk. The database now refuses:
--   * a 6th support ticket from the same email within one hour
--   * more than 100 support tickets in total within ten minutes
--   * more than 500 waitlist sign-ups in total within ten minutes
-- Refusals use SQLSTATE 'LD429' so the API routes can answer "try again later".
-- Limits sit well above real traffic (about $30/day of ads, a handful of tickets).

create index if not exists support_tickets_email_created_idx on public.support_tickets (email, created_at);
create index if not exists support_tickets_created_idx on public.support_tickets (created_at);
create index if not exists waitlist_created_idx on public.waitlist (created_at);

-- Counting needs to see every row, but anonymous visitors cannot read these
-- tables, so the check runs as the table owner (security definer) with an empty
-- search_path.
create or replace function public.throttle_support_ticket() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.support_tickets t
        where t.email = new.email and t.created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Too many messages from this address. Try again later.' using errcode = 'LD429';
  end if;
  if (select count(*) from public.support_tickets t
        where t.created_at > now() - interval '10 minutes') >= 100 then
    raise exception 'Support is busy. Try again later.' using errcode = 'LD429';
  end if;
  return new;
end;
$$;

create or replace function public.throttle_waitlist() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.waitlist w
        where w.created_at > now() - interval '10 minutes') >= 500 then
    raise exception 'The waitlist is busy. Try again later.' using errcode = 'LD429';
  end if;
  return new;
end;
$$;

create trigger support_tickets_throttle before insert on public.support_tickets
  for each row execute function public.throttle_support_ticket();

create trigger waitlist_throttle before insert on public.waitlist
  for each row execute function public.throttle_waitlist();

-- Trigger functions run only from triggers; nobody may call them through the API.
revoke execute on function public.throttle_support_ticket() from public, anon, authenticated;
revoke execute on function public.throttle_waitlist() from public, anon, authenticated;
