-- Regression test for 0004_messages_server_write_only.sql.
-- Run only against a disposable local database or Supabase development branch.
-- This test reads privilege/policy metadata and never inserts app data.
begin;
create extension if not exists pgtap with schema extensions;

select plan(8);

select ok(
  not has_table_privilege('authenticated', 'public.messages', 'INSERT'),
  'authenticated cannot insert messages'
);
select ok(
  not has_table_privilege('authenticated', 'public.messages', 'UPDATE'),
  'authenticated cannot update messages'
);
select ok(
  not has_table_privilege('authenticated', 'public.messages', 'DELETE'),
  'authenticated cannot delete messages'
);
select ok(
  has_table_privilege('authenticated', 'public.messages', 'SELECT'),
  'authenticated can read messages subject to RLS'
);
select ok(
  has_table_privilege('service_role', 'public.messages', 'INSERT'),
  'server role can persist completed turns'
);
select ok(
  has_table_privilege('service_role', 'public.messages', 'UPDATE')
    and has_table_privilege('service_role', 'public.messages', 'DELETE'),
  'server role retains administrative write privileges'
);
select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'messages'
      and policyname = 'Pro users can read only their own messages'
      and cmd = 'SELECT'
      and qual like '%auth.uid%'
      and qual like '%profiles%'
  ),
  'Pro history uses an owner-scoped SELECT policy'
);
select is(
  (select count(*)::integer from pg_policies
   where schemaname = 'public'
     and tablename = 'messages'
     and 'authenticated' = any(roles)
     and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')),
  0,
  'authenticated has no write-capable message policy'
);

select * from finish();
rollback;
