-- Security review: read-only isolation check. Run in the SQL editor (staging first).
-- A signed-in stranger and an anonymous visitor must see 0 rows of anyone's data,
-- even when the tables hold rows. Nothing is written; the transaction rolls back.
begin;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000000aa","role":"authenticated"}', true);
set local role authenticated;
select 'stranger' as who,
  (select count(*) from public.profiles) as profiles,
  (select count(*) from public.workspaces) as workspaces,
  (select count(*) from public.documents) as documents,
  (select count(*) from public.consents) as consents,
  (select count(*) from public.activity_log) as activity,
  (select count(*) from public.support_tickets) as tickets,
  (select count(*) from public.waitlist) as waitlist,
  (select count(*) from storage.objects where bucket_id = 'documents') as files;
rollback;

begin;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select 'anon' as who,
  (select count(*) from public.profiles) as profiles,
  (select count(*) from public.workspaces) as workspaces,
  (select count(*) from public.documents) as documents,
  (select count(*) from public.support_tickets) as tickets,
  (select count(*) from public.waitlist) as waitlist,
  (select count(*) from storage.objects where bucket_id = 'documents') as files;
rollback;
