-- Apply once after the original invitation service. No question data or secrets.
begin;
alter table sifa_private.invites
 add column note text not null default '' check (char_length(note)<=100),
 add column revoked_at timestamptz,
 add column suffix text,
 add column revision int not null default 0;

-- A new invitation may grant access again to a previously revoked device/account.
create unique index current_invite_device on sifa_private.invites(device_hash) where revoked_at is null;
create unique index current_invite_account on sifa_private.invites(github_id) where revoked_at is null;
alter table sifa_private.invites drop constraint invites_device_hash_key, drop constraint invites_github_id_key;

create function sifa_private.change_invite() returns trigger
language plpgsql set search_path='' as $$
begin
 new.revision:=old.revision+1;
 new.suffix:=coalesce(old.suffix,right(old.code,4));
 return new;
end $$;
revoke all on function sifa_private.change_invite() from public,anon,authenticated;
create trigger track_invite_change before update on sifa_private.invites
 for each row execute function sifa_private.change_invite();

create or replace function sifa_private.member() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(sifa_private.github()='50324430',false) or exists(
  select 1 from sifa_private.invites where github_id=sifa_private.github() and revoked_at is null
 )
$$;

create or replace function public.quiz_access(device text,invite text default '',link_account boolean default false,fetch_bank boolean default true)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 gid text:=sifa_private.github();
 admin boolean:=coalesce(gid='50324430',false);
 member boolean:=sifa_private.member();
 h bytea; grant_id bigint; bound text; payload jsonb;
begin
 if device ~ '^[a-f0-9]{64}$' then
  h:=sha256(convert_to(device,'UTF8'));
  select id,github_id into grant_id,bound from sifa_private.invites
   where device_hash=h and revoked_at is null for update;
 end if;
 if not member and grant_id is null and h is not null and invite ~ '^[A-F0-9]{20}$' then
  update sifa_private.invites set code=null,device_hash=h,used_at=now(),github_id=case when link_account then gid end
   where code=invite and used_at is null and revoked_at is null returning id,github_id into grant_id,bound;
 end if;
 if not member and grant_id is not null and link_account and gid is not null and bound is null then
  update sifa_private.invites set github_id=gid
   where id=grant_id and github_id is null and revoked_at is null returning github_id into bound;
 end if;
 if grant_id is not null then member:=member or coalesce(bound=gid,false); end if;
 if not member and grant_id is null then return jsonb_build_object('allowed',false); end if;
 if fetch_bank then select items into strict payload from sifa_private.bank where id=1; end if;
 return jsonb_build_object('allowed',true,'owner',admin,'member',member,'canBind',not member and bound is null,'questions',payload);
end $$;

-- The caller must send the revision displayed when confirming each edit.
create function public.invite_admin(op text default 'list', targets jsonb default '[]'::jsonb, memo text default '', quantity int default 0)
returns jsonb language plpgsql security definer set search_path='' as $$
declare n int; touched int; generated bigint[]; records jsonb;
begin
 if sifa_private.github() is distinct from '50324430' then raise insufficient_privilege; end if;
 if targets is null or jsonb_typeof(targets)<>'array' then raise invalid_parameter_value; end if;
 n:=jsonb_array_length(targets);
 if op='generate' then
  if quantity is null or quantity not between 1 and 100 then raise invalid_parameter_value; end if;
  with batch as (
   insert into sifa_private.invites(created_at) select now() from generate_series(1,quantity) returning id
  ) select array_agg(id) into generated from batch;
 elsif op in ('note','revoke') then
  if n<1 or n>500 or (op='note' and (n<>1 or memo is null or char_length(memo)>100)) then
   raise invalid_parameter_value;
  end if;
  update sifa_private.invites i
   set note=case when op='note' then btrim(memo) else i.note end,
       revoked_at=case when op='revoke' then now() else i.revoked_at end
   from jsonb_to_recordset(targets) as t(id bigint,revision int)
   where i.id=t.id and i.revision=t.revision and (op='note' or i.revoked_at is null);
  get diagnostics touched=row_count;
  if touched<>n then raise exception 'invite_changed' using errcode='P4001'; end if;
 elsif op is distinct from 'list' then raise invalid_parameter_value;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object(
   'id',id,'revision',revision,'note',note,'suffix',coalesce(suffix,right(code,4)),
   'code',case when revoked_at is null then code end,
   'usedAt',used_at,'revokedAt',revoked_at,'bound',github_id is not null
  ) order by id desc),'[]'::jsonb) into records from sifa_private.invites;
 return jsonb_build_object('items',records,'generated',coalesce(generated,'{}'::bigint[]));
end $$;
revoke all on function public.invite_admin(text,jsonb,text,int) from public,anon,authenticated;
grant execute on function public.invite_admin(text,jsonb,text,int) to authenticated;

-- Older open tabs should never offer an invalidated code.
create or replace function public.manage_invites(amount int default 0) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if sifa_private.github() is distinct from '50324430' then raise insufficient_privilege; end if;
 if amount is null or amount not between 0 and 100 then raise invalid_parameter_value; end if;
 if amount>0 then perform public.invite_admin('generate','[]'::jsonb,'',amount); end if;
 return (select jsonb_build_object('used',count(*) filter(where used_at is not null),'bound',count(github_id),
   'available',coalesce(jsonb_agg(jsonb_build_object('id',id,'code',code) order by id desc)
    filter(where code is not null),'[]'::jsonb)) from sifa_private.invites where revoked_at is null);
end $$;

-- Smoke tests are rolled back in a subtransaction. Only freshly created rows are touched.
do $$
declare owner_uid uuid; data jsonb; a jsonb; b jsonb; test_device text; test_code text;
begin
 select user_id into strict owner_uid from auth.identities where provider='github' and provider_id='50324430';
 begin
  perform public.invite_admin(); raise exception 'admin leak';
 exception when insufficient_privilege then null; end;
 begin
  perform set_config('request.jwt.claim.sub',owner_uid::text,true);
  test_device:=encode(extensions.gen_random_bytes(32),'hex');
  data:=public.invite_admin('generate','[]','',2);
  select x into strict a from jsonb_array_elements(data->'items') x where x->'id'=data->'generated'->0;
  select x into strict b from jsonb_array_elements(data->'items') x where x->'id'=data->'generated'->1;
  perform public.invite_admin('note',jsonb_build_array(a),'sample');
  perform set_config('request.jwt.claim.sub','',true);
  if (public.quiz_access(test_device,a->>'code',false,false)->>'allowed') is distinct from 'true' then raise exception 'redeem'; end if;
  perform set_config('request.jwt.claim.sub',owner_uid::text,true);
  begin
   perform public.invite_admin('revoke',jsonb_build_array(a,b)); raise exception 'stale edit accepted';
  exception when sqlstate 'P4001' then null; end;
  select x into strict a from jsonb_array_elements(public.invite_admin()->'items') x where x->'id'=a->'id';
  if a->>'note' is distinct from 'sample' or a->>'code' is not null then raise exception 'note lost'; end if;
  perform public.invite_admin('revoke',jsonb_build_array(a,b));
  select public.invite_admin('generate','[]','',1) into data;
  select x->>'code' into strict test_code from jsonb_array_elements(data->'items') x where x->'id'=data->'generated'->0;
  perform set_config('request.jwt.claim.sub','',true);
  if (public.quiz_access(test_device,b->>'code',false,false)->>'allowed') is distinct from 'false' then raise exception 'revocation failed'; end if;
  if (public.quiz_access(test_device,test_code,false,false)->>'allowed') is distinct from 'true' then raise exception 'replacement failed'; end if;
  raise exception sqlstate 'P9001';
 exception when sqlstate 'P9001' then null; end;
end $$;
commit;
select 'invite management verified' as result;
