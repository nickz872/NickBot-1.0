-- NickBot 1.0, Milestone 3: conversation history is written only by the trusted server.
-- Authenticated clients may read their own Pro history but cannot insert or alter
-- messages, including rows claiming the assistant role.
begin;

alter table public.messages enable row level security;

-- Remove the earlier permissive policies before installing the read-only policy.
drop policy if exists "Users can read only their own messages" on public.messages;
drop policy if exists "Users can insert only their own messages" on public.messages;
drop policy if exists "Pro users manage their own messages" on public.messages;

revoke all on table public.messages from public, anon, authenticated;
grant select on table public.messages to authenticated;
grant select, insert, update, delete on table public.messages to service_role;

create policy "Pro users can read only their own messages"
  on public.messages for select to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.profiles as p
      where p.id = (select auth.uid()) and p.tier = 'pro'
    )
  );

commit;
