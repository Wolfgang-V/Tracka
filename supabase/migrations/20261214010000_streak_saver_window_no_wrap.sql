-- due_streak_saver_nudges: the 6pm window was `time '18:00' + window`, and
-- time arithmetic wraps at midnight, so window_minutes >= 360 made the
-- window empty (found by the reviewer testing with 360). Harmless at the
-- default 6, but compare full local timestamps instead so any width works.
-- Everything else is unchanged from 20261214000000.

create or replace function public.due_streak_saver_nudges(window_minutes integer default 6)
returns table (user_id uuid, username text, subscription jsonb, local_date date)
language sql
stable
security definer
set search_path to 'public'
as $$
  with settings as (
    select
      ps.user_id,
      p.username,
      ps.subscription,
      (now() at time zone coalesce(p.timezone, rs.timezone, 'Africa/Lagos')) as local_now
    from push_subscriptions ps
    join profiles p on p.id = ps.user_id
    left join reminder_settings rs on rs.user_id = ps.user_id
    where coalesce(rs.night_enabled, true)
  ),
  days as (
    select s.*, (s.local_now - interval '4 hours')::date as today
    from settings s
    where s.local_now >= s.local_now::date + time '18:00'
      and s.local_now < s.local_now::date + time '18:00' + make_interval(mins => window_minutes)
  )
  select d.user_id, d.username, d.subscription, d.today as local_date
  from days d
  where not exists (
      select 1 from routine_completions rc
      where rc.user_id = d.user_id and rc.time_of_day = 'PM'
        and rc.completed_date in (d.today, d.today - 1)
    )
    and exists (
      select 1 from routine_completions rc
      where rc.user_id = d.user_id and rc.time_of_day = 'PM'
        and rc.completed_date = d.today - 2
    )
    and not exists (
      select 1 from streak_nudge_log l
      where l.user_id = d.user_id and l.local_date = d.today
    );
$$;

revoke all on function public.due_streak_saver_nudges(integer) from public, anon, authenticated;
grant execute on function public.due_streak_saver_nudges(integer) to service_role;
