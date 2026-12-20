-- NickBot 1.0, Milestone 3: atomic, backend-only daily quota consumption.
begin;

create function public.consume_daily_quota(target_user_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  profile public.profiles%rowtype;
  checked_at timestamptz := now();
begin
  -- Serialize all quota requests targeting the same profile, including resets.
  select p.* into profile
  from public.profiles as p
  where p.id = target_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'NickBot profile not found';
  end if;

  if checked_at >= profile.quota_reset_at then
    update public.profiles
    set daily_messages_used = 0,
        quota_reset_at = checked_at + interval '1 day',
        updated_at = checked_at
    where id = target_user_id
    returning * into profile;
  end if;

  -- The trusted backend maintains tier; billing synchronization is out of scope.
  if profile.tier = 'pro' then
    return jsonb_build_object(
      'allowed', true, 'tier', 'pro', 'remaining', -1, 'max_tokens', 2048
    );
  end if;

  if profile.daily_messages_used < 15 then
    update public.profiles
      set daily_messages_used = daily_messages_used + 1,
          updated_at = checked_at
      where id = target_user_id
      returning * into profile;

    return jsonb_build_object(
      'allowed', true, 'tier', 'free',
      'remaining', 15 - profile.daily_messages_used, 'max_tokens', 512
    );
  end if;

  return jsonb_build_object(
    'allowed', false, 'tier', 'free',
    'remaining', 0, 'reset_at', profile.quota_reset_at
  );
end;
$$;

-- This is an internal RPC, not a client-callable function.
revoke all on function public.consume_daily_quota(uuid) from public, anon, authenticated;
grant execute on function public.consume_daily_quota(uuid) to service_role;

commit;
