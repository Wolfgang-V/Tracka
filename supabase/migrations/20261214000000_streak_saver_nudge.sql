-- Streak grace + "don't lose your streak" push.
--
-- The app's streak (calculateStreaks in src/lib/core/skinReport.js, night
-- routine completions) now survives ONE missed day; two missed in a row
-- break it. On the day after a miss (the last chance), send-reminders
-- pushes once, at 6pm local (the night routine opens at 5pm):
--   "Don't lose your streak 🔥" / "Log on to Tracka+ to tick your routine."
--
-- Due when, on the user's local day (4am cutoff, same as the app):
--   - no night completion yesterday (the missed day),
--   - a night completion the day before (so there's a live streak to save),
--   - no night completion yet today,
--   - not already sent today, has a push subscription, and hasn't turned
--     night reminders off.
--
-- Timezone: profiles.timezone (synced from the phone, migration
-- 20261212062522, so that one must be applied first), then the reminder
-- settings one, then Lagos.
--
-- Deploy order: either way round is safe. The send-reminders function
-- treats a missing RPC as an error in its diag and carries on with the
-- other notifications; this migration on its own sends nothing.

create table if not exists public.streak_nudge_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  local_date date not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, local_date)
);

alter table public.streak_nudge_log enable row level security;
-- No policies: only the service role (send-reminders) reads or writes it.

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
    where s.local_now::time >= time '18:00'
      and s.local_now::time < time '18:00' + make_interval(mins => window_minutes)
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
