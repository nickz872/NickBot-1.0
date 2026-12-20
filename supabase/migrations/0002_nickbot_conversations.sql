-- NickBot 1.0, Milestone 3: conversation storage.
begin;

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id text not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  tokens_used integer not null default 0 check (tokens_used >= 0),
  created_at timestamptz not null default now()
);

alter table public.messages enable row level security;
revoke all on table public.messages from public, anon, authenticated;
grant select, insert on table public.messages to authenticated;
grant select, insert, update, delete on table public.messages to service_role;

create policy "Users can read only their own messages"
  on public.messages for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can insert only their own messages"
  on public.messages for insert to authenticated
  with check ((select auth.uid()) = user_id);

create index messages_user_session_created_idx
  on public.messages (user_id, session_id, created_at desc);

commit;
