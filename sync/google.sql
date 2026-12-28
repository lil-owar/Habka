create schema habka_accounts;
revoke all on schema habka_accounts from public,anon,authenticated;
-- Authenticated Google libraries. The old pairing tables are left untouched.
create table habka_accounts.google_books (
  account uuid primary key references auth.users(id) on delete cascade,
  file_id text not null check (file_id ~ '^[a-zA-Z0-9_-]{8,180}$'),
  rev bigint not null default 0,
  manifest text not null default '',
  pieces jsonb not null default '{}'::jsonb,
  check(jsonb_typeof(pieces)='object' and octet_length(manifest)<=1000000 and
    octet_length(pieces::text)+octet_length(manifest)<=60000000)
);
alter table habka_accounts.google_books enable row level security;
revoke all on habka_accounts.google_books from public,anon,authenticated;
grant usage on schema habka_accounts to authenticated;
grant select,insert(account,file_id),update(rev,manifest,pieces) on habka_accounts.google_books to authenticated;
create policy own_books on habka_accounts.google_books for all to authenticated
using (account=(select auth.uid()) and (select auth.jwt())->'app_metadata'->>'provider'='google')
with check (account=(select auth.uid()) and (select auth.jwt())->'app_metadata'->>'provider'='google');

create function public.habka_google(op text,args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  who uuid:=auth.uid();
  answer jsonb;
begin
  if who is null or coalesce(auth.jwt()->'app_metadata'->>'provider','')<>'google' then
    raise exception 'Google account required';
  end if;
  if op='init' then
    insert into habka_accounts.google_books(account,file_id) values (who,args->>'file')
      on conflict(account) do nothing;
  end if;
  if op in ('head','init') then
    select jsonb_build_object('file',file_id,'rev',rev) into answer
      from habka_accounts.google_books where account=who;
  elsif op='read' then
    select jsonb_build_object('rev',rev,'manifest',manifest,'pieces',
      pieces - array(select jsonb_array_elements_text(args->'cached'))) into answer
      from habka_accounts.google_books where account=who;
  elsif op='write' then
    update habka_accounts.google_books set
      pieces=(pieces - array(select jsonb_array_elements_text(args->'removed'))) || (args->'changed'),
      manifest=args->>'manifest', rev=rev+1
      where account=who and rev=(args->>'rev')::bigint
      returning to_jsonb(rev) into answer;
    if not found then raise exception 'stale'; end if;
  else raise exception 'unknown operation'; end if;
  return answer;
end $$;
revoke all on function public.habka_google(text,jsonb) from public,anon;
grant execute on function public.habka_google(text,jsonb) to authenticated;
