begin;
create table public.study_progress (
 user_id uuid primary key references auth.users(id) on delete cascade,
 version integer not null check (version > 0),
 payload jsonb not null check (jsonb_typeof(payload)='object' and octet_length(payload::text)<2000000)
);
alter table public.study_progress enable row level security;
revoke all on public.study_progress from public, anon, authenticated;
grant select,insert,update on public.study_progress to authenticated;
create policy own_progress on public.study_progress for all to authenticated
 using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
commit;
