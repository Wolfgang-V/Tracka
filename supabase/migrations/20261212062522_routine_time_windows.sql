-- Routine time windows: morning can be ticked 4am–2pm, night 5pm–4am, in the
-- user's local time. Mirrors src/lib/core/routineWindows.js; the app locks the
-- buttons, this stops a changed phone clock or a direct API call getting round
-- it (the points race and SPF challenge pay out on these ticks).
--
-- Whose local time: profiles.timezone, which the app keeps in sync with the
-- phone's timezone on every launch. Until a user's app has synced it (null),
-- or if it holds a name Postgres doesn't know, the server doesn't enforce
-- anything for them and the app's lock is all there is. That's deliberate:
-- wrongly refusing a real tick is worse than missing a rare cheat.
--
-- Only inserts (and updates of routine_completions, which the app upserts)
-- are checked. Unticking earns nothing, and checking deletes would also block
-- the ON DELETE CASCADE from routine_steps / auth.users.
-- Service role and SQL (auth.uid() is null) are never blocked.
--
-- Ship order: this migration BEFORE the app. The app writes
-- profiles.timezone on launch; without the column that write just fails
-- quietly, but the lock would only be client-side until this lands.

alter table public.profiles add column if not exists timezone text;

-- 'open' | 'closed' | 'notYet' | 'wrongDay' | null (not enforced).
create or replace function public.routine_window_state(
  p_user uuid, p_slot text, p_local_date date
)
returns text
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  v_tz text;
  v_shifted timestamp; -- local time minus 4h, so the day starts at 00:00
  v_hours numeric;
begin
  select timezone into v_tz from profiles where id = p_user;
  if v_tz is null then
    return null;
  end if;

  begin
    v_shifted := (now() at time zone v_tz) - interval '4 hours';
  exception when others then
    return null; -- unknown timezone name
  end;

  -- Only today's row can be written (no back-filling earlier days).
  if p_local_date <> v_shifted::date then
    return 'wrongDay';
  end if;

  v_hours := extract(epoch from v_shifted::time) / 3600; -- 0 = 4am
  if p_slot = 'AM' then
    return case when v_hours < 10 then 'open' else 'closed' end;   -- before 2pm
  end if;
  return case when v_hours >= 13 then 'open' else 'notYet' end;    -- from 5pm
end;
$$;

revoke all on function public.routine_window_state(uuid, text, date) from public, anon, authenticated;

create or replace function public.raise_if_routine_window_shut(
  p_user uuid, p_slot text, p_local_date date
)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_state text;
begin
  if auth.uid() is null then
    return;
  end if;

  v_state := routine_window_state(p_user, p_slot, p_local_date);
  if v_state = 'closed' then
    raise exception 'ROUTINE_WINDOW_CLOSED: morning routine closes at 2pm' using errcode = 'P0001';
  elsif v_state = 'notYet' then
    raise exception 'ROUTINE_WINDOW_NOT_YET: night routine opens at 5pm' using errcode = 'P0001';
  elsif v_state = 'wrongDay' then
    raise exception 'ROUTINE_WINDOW_WRONG_DAY: only today can be ticked' using errcode = 'P0001';
  end if;
end;
$$;

revoke all on function public.raise_if_routine_window_shut(uuid, text, date) from public, anon, authenticated;

-- Step ticks: the slot comes from the step's routine.
create or replace function public.enforce_step_tick_window()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_slot text;
begin
  select r.time_of_day into v_slot
  from routine_steps rs
  join routines r on r.id = rs.routine_id
  where rs.id = new.routine_step_id;

  if v_slot in ('AM', 'PM') then
    perform raise_if_routine_window_shut(new.user_id, v_slot, new.local_date);
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_step_tick_window() from public, anon, authenticated;

drop trigger if exists routine_step_tick_window on public.routine_step_completions;
create trigger routine_step_tick_window
  before insert on public.routine_step_completions
  for each row execute function public.enforce_step_tick_window();

-- "Complete morning/night routine".
create or replace function public.enforce_routine_completion_window()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  perform raise_if_routine_window_shut(new.user_id, new.time_of_day, new.completed_date);
  return new;
end;
$$;

revoke all on function public.enforce_routine_completion_window() from public, anon, authenticated;

drop trigger if exists routine_completion_window on public.routine_completions;
create trigger routine_completion_window
  before insert or update on public.routine_completions
  for each row execute function public.enforce_routine_completion_window();
