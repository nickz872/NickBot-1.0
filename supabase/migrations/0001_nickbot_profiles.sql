-- NickBot 1.0, Milestone 2. Apply only to the intended NickBot database.
-- Deliberately fails if public.profiles or the named auth trigger already
-- exists: never silently overwrite an unrelated application's schema.
begin;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  tier text not null default 'free' check (tier in ('free', 'pro')),
  subscription_status text not null default 'active'
    check (subscription_status in ('active', 'trialing', 'past_due', 'canceled')),
  daily_messages_used integer not null default 0 check (daily_messages_used >= 0),
  quota_reset_at timestamptz not null default (now() + interval '1 day'),
  stripe_customer_id text,
  stripe_subscription_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Explicit privileges: clients have no INSERT, UPDATE or DELETE privileges.
-- Only a trusted backend role may change usage or entitlement fields later.
revoke all on table public.profiles from public, anon, authenticated;
grant select on table public.profiles to authenticated;
grant select, insert, update, delete on table public.profiles to service_role;

create policy "Users can read only their own profile"
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

-- Trigger code needs table INSERT privileges ordinary users don't have.
-- Keep SECURITY DEFINER in a non-exposed schema, with a fixed search path
-- and no direct execution rights for client-facing roles.
create schema nickbot_private;
revoke all on schema nickbot_private from public, anon, authenticated;

create function nickbot_private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, tier, daily_messages_used)
  values (new.id, new.email, 'free', 0);
  return new;
end;
$$;

revoke all on function nickbot_private.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function nickbot_private.handle_new_user();

commit;
