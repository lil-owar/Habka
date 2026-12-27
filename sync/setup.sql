-- Run once in the dedicated Supabase project's SQL editor.
begin;
create schema if not exists habka_private;
revoke all on schema habka_private from public, anon, authenticated;
create table if not exists habka_private.activations(digest text primary key);
alter table habka_private.activations enable row level security;
create table if not exists habka_private.vaults (
  id uuid primary key, owner_hash text unique not null,
  rev bigint not null default 0, payload text,
  invite uuid unique, expires timestamptz, request jsonb, reply text
);
create table if not exists habka_private.devices (
  vault uuid references habka_private.vaults on delete cascade,
  token_hash text primary key, added timestamptz default now()
);
alter table habka_private.vaults enable row level security;
alter table habka_private.devices enable row level security;
create or replace function public.habka_sync(op text, args jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v habka_private.vaults;
  token_digest text := encode(sha256(convert_to(args->>'token','UTF8')), 'hex');
  owner_ok boolean;
begin
  if op='claim' and args->>'ownerHash' ~ '^[0-9a-f]{64}$' then
    delete from habka_private.activations where digest=token_digest;
    if not found then raise exception 'invalid activation'; end if;
    insert into habka_private.vaults(id,owner_hash) values((args->>'id')::uuid,args->>'ownerHash');
    return 'true';
  end if;
  if op in ('join','collect') then
    select * into strict v from habka_private.vaults
      where invite=(args->>'invite')::uuid and expires > clock_timestamp() for update;
    if op='join' and v.request is null and length(args->>'publicKey')=44
      and args->>'hash' ~ '^[0-9a-f]{64}$' then
      update habka_private.vaults set request=jsonb_build_object('publicKey',args->>'publicKey','hash',args->>'hash') where id=v.id;
      return 'true';
    elsif op='collect' and v.request->>'hash'=token_digest then
      return jsonb_build_object('reply',v.reply);
    end if;
    raise exception 'invalid invitation';
  end if;
  select * into strict v from habka_private.vaults where id=(args->>'id')::uuid for update;
  owner_ok := coalesce(v.owner_hash=token_digest,false);
  if not owner_ok and not exists(select from habka_private.devices where vault=v.id and token_hash=token_digest)
    then raise exception 'access denied'; end if;
  if op='read' then return jsonb_build_object('rev',v.rev,'payload',v.payload);
  elsif op='write' and v.rev=(args->>'rev')::bigint and length(args->>'payload') between 56 and 12000000 then
    update habka_private.vaults set rev=rev+1,payload=args->>'payload' where id=v.id;
    return to_jsonb(v.rev+1);
  elsif not owner_ok then raise exception 'denied or stale';
  elsif op='invite' then
    update habka_private.vaults set invite=(args->>'invite')::uuid, expires=clock_timestamp()+interval '60 seconds',
      request=null,reply=null where id=v.id;
  elsif op='pending' and v.invite=(args->>'invite')::uuid and v.expires>clock_timestamp() then
    return jsonb_build_object('request',v.request);
  elsif op='approve' and v.invite=(args->>'invite')::uuid and v.expires>clock_timestamp()
    and v.request->>'hash'=args->>'hash' and v.reply is null and length(args->>'reply')<2048 then
    insert into habka_private.devices(vault,token_hash) values(v.id,args->>'hash');
    update habka_private.vaults set reply=args->>'reply',expires=clock_timestamp()+interval '30 seconds' where id=v.id;
  elsif op='devices' then
    return coalesce((select jsonb_agg(jsonb_build_object('hash',token_hash,'added',added)) from habka_private.devices where vault=v.id),'[]');
  elsif op='revoke' then
    delete from habka_private.devices where vault=v.id and token_hash=args->>'hash';
    update habka_private.vaults set invite=null,request=null,reply=null where id=v.id;
  else raise exception 'invalid or stale operation';
  end if;
  return 'true';
end $$;
revoke all on function public.habka_sync(text,jsonb) from public,authenticated;
grant execute on function public.habka_sync(text,jsonb) to anon;
commit;

