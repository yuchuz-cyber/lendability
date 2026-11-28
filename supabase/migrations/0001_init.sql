-- Lendability: initial schema. Every table has row level security on.
-- Rule of thumb: a signed-in user can only ever see and change their own rows.

create extension if not exists pgcrypto;

-- Profiles: one per account, created by trigger on sign-up.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  plan text not null default 'trial' check (plan in ('trial', 'starter', 'pro', 'operator', 'file', 'canceled')),
  trial_ends_at timestamptz not null default (now() + interval '14 days'),
  stripe_customer_id text,
  created_at timestamptz not null default now()
);

-- Workspace: the investor's profile, deal, documents and loan tracker as one JSON document.
create table public.workspaces (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Uploaded files. The file itself lives in the private "documents" storage bucket.
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('credit_report', 'bank_statement', 'entity', 'settlement', 'other')),
  storage_path text not null unique,
  filename text,
  pages int,
  redaction_count int not null default 0,
  redaction_method text not null default 'none' check (redaction_method in ('automatic', 'self_attested', 'none')),
  created_at timestamptz not null default now()
);

-- Record of each legal acceptance (terms version + time).
create table public.consents (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  version text not null,
  accepted_at timestamptz not null default now()
);

-- Audit trail of security-relevant actions (uploads, deletions, AI use).
create table public.activity_log (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete set null,
  action text not null,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Support tickets from the contact form. Anyone may create one; only the owner can read it.
create table public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  email text not null check (char_length(email) <= 254),
  topic text not null check (topic in ('account', 'billing', 'cancel', 'credit_report', 'privacy', 'bug', 'other')),
  message text not null check (char_length(message) between 5 and 5000),
  status text not null default 'open' check (status in ('open', 'answered', 'closed')),
  created_at timestamptz not null default now()
);

-- Waitlist for the soft launch.
create table public.waitlist (
  id bigint generated always as identity primary key,
  email text not null unique check (char_length(email) <= 254),
  loan_type text,
  state text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.documents enable row level security;
alter table public.consents enable row level security;
alter table public.activity_log enable row level security;
alter table public.support_tickets enable row level security;
alter table public.waitlist enable row level security;

create policy "own profile: read" on public.profiles for select to authenticated using ((select auth.uid()) = id);
create policy "own profile: update name" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
-- Plan, trial and Stripe fields are changed only by the server (service role), never by the user.
revoke update on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

create policy "own workspace: read" on public.workspaces for select to authenticated using ((select auth.uid()) = user_id);
create policy "own workspace: insert" on public.workspaces for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own workspace: update" on public.workspaces for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "own documents: read" on public.documents for select to authenticated using ((select auth.uid()) = user_id);
create policy "own documents: insert" on public.documents for insert to authenticated with check ((select auth.uid()) = user_id and storage_path like (auth.uid()::text || '/%'));
create policy "own documents: delete" on public.documents for delete to authenticated using ((select auth.uid()) = user_id);

create policy "own consents: read" on public.consents for select to authenticated using ((select auth.uid()) = user_id);
create policy "own consents: insert" on public.consents for insert to authenticated with check ((select auth.uid()) = user_id);

create policy "own activity: read" on public.activity_log for select to authenticated using ((select auth.uid()) = user_id);
create policy "own activity: insert" on public.activity_log for insert to authenticated with check ((select auth.uid()) = user_id);

create policy "support: anyone can open a ticket" on public.support_tickets for insert to anon, authenticated
  with check (user_id is null or user_id = (select auth.uid()));
create policy "support: owner reads own" on public.support_tickets for select to authenticated using ((select auth.uid()) = user_id);

create policy "waitlist: anyone can join" on public.waitlist for insert to anon, authenticated with check (true);
-- No select policy on waitlist: emails are readable only by the service role.

-- New account: create the profile and record the terms accepted at sign-up.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, new.raw_user_meta_data ->> 'full_name');
  insert into public.workspaces (user_id) values (new.id);
  if new.raw_user_meta_data ? 'terms_version' then
    insert into public.consents (user_id, kind, version)
    values (new.id, 'terms_privacy_disclosures', new.raw_user_meta_data ->> 'terms_version');
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- Keep workspace timestamps current.
create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
create trigger workspaces_touch before update on public.workspaces for each row execute function public.touch_updated_at();

-- Private, encrypted-at-rest storage. Files sit under a folder named for the owner's user id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 15728640, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy "documents bucket: owner reads" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "documents bucket: owner uploads" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "documents bucket: owner deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
