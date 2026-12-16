// Today's routine: what's due, ticking a step, completing a routine.
// Shared rules for the Expo app (mobile/app/index.jsx) and, once the mobile
// branch merges, the web app (App.jsx still has its own copy until then)
// to keep the rules in one place: 2pm/5pm windows, the streak only counting
// a *completed* night routine, timezone sync for the server-side checks.
//
// Nothing here touches the DOM or window, so it runs on both.

import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { localDateString, planNight } from '../lib/core/planNight'
import { routineWindow, routineWindowMessage } from '../lib/core/routineWindows'
import { deviceTimezone } from '../lib/core/region'
import { updateCache } from './queryClient'
import { getCompletedSteps, updateCompletedSteps, useRoutines } from './routine'
import { diaryKeys, fetchStepHistory } from './diary'

// --- timezone ---------------------------------------------------------------

// The database checks routine time windows and times the streak push in
// profiles.timezone (migration 20261212062522), so keep it matching the
// phone. Only writes when it changed; a failure just means the server
// doesn't enforce for this user.
export async function syncProfileTimezone(userId) {
  const tz = deviceTimezone()
  if (!userId || !tz) return
  const { error } = await supabase
    .from('profiles')
    .update({ timezone: tz })
    .eq('id', userId)
    .or(`timezone.is.null,timezone.neq.${tz}`)
  if (error) console.error('TIMEZONE SYNC ERROR:', error)
}

// Friendly text for the database refusing a tick outside its time window.
export function routineWindowError(error) {
  const msg = error?.message || ''
  if (msg.includes('ROUTINE_WINDOW_CLOSED')) return routineWindowMessage('AM', 'closed')
  if (msg.includes('ROUTINE_WINDOW_NOT_YET')) return routineWindowMessage('PM', 'notYet')
  if (msg.includes('ROUTINE_WINDOW_WRONG_DAY')) return 'That day has ended. Refresh to see today’s routine.'
  return null
}

// --- what's due today -------------------------------------------------------

function toPlanStep(step, slot) {
  const up = step.user_products
  return {
    id: step.id,
    name: up?.products?.name || step.step_name,
    brand: up?.products?.brand,
    category: up?.products?.category,
    ingredients: up?.products?.ingredients,
    // Actives conflict rules don't apply in the morning.
    ...(slot === 'AM' ? { active: 'none' } : {}),
    frequency: step.frequency,
    daysOfWeek: step.days_of_week,
    step_order: step.step_order,
    opened_date: up?.opened_date ?? null,
    pao_months: up?.pao_months ?? null,
    userProduct: up ?? null,
    expiry_date: up?.expiry_date ?? null,
    marked_expired_at: up?.marked_expired_at ?? null,
  }
}

// Both routines through the same day-of-week/cadence/restrictions engine.
// plan.steps is what's due today; "Complete routine" needs all of those.
export function planToday({ amSteps, pmSteps, history, restrictions, today = localDateString() }) {
  const past = (history || []).filter((entry) => entry.local_date < today)
  return {
    amPlan: planNight({ today, steps: amSteps.map((s) => toPlanStep(s, 'AM')), history: past, restrictions }),
    nightPlan: planNight({ today, steps: pmSteps.map((s) => toPlanStep(s, 'PM')), history: past, restrictions }),
  }
}

// Clinical restrictions planNight enforces. skin_profiles can have more
// than one row per user, so take the newest.
export async function fetchRestrictions(userId) {
  const { data } = await supabase
    .from('skin_profiles')
    .select('pregnant_or_breastfeeding')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  return { pregnancy: data?.pregnant_or_breastfeeding === true }
}

// Everything Today needs in one hook (the Expo app uses it; the web app
// still wires the same pieces up itself in App.jsx).
export function useTodayPlan(userId) {
  const routines = useRoutines(userId)
  const history = useQuery({
    queryKey: diaryKeys.stepHistory(userId),
    queryFn: () => fetchStepHistory(userId),
    enabled: !!userId,
  })
  const restrictions = useQuery({
    queryKey: ['today', 'restrictions', userId],
    queryFn: () => fetchRestrictions(userId),
    enabled: !!userId,
  })
  const ready = routines.routinesReady && history.data !== undefined && restrictions.data !== undefined
  const plans = ready
    ? planToday({
        amSteps: routines.amSteps,
        pmSteps: routines.pmSteps,
        history: history.data,
        restrictions: restrictions.data,
      })
    : null
  return { ...routines, ...plans, ready }
}

// --- actions ----------------------------------------------------------------
// Each returns null on success, or a message to show the person.

// Tick or untick one step. slot ('AM' | 'PM') is the step's routine.
export async function toggleStep(userId, stepId, slot) {
  if (slot && routineWindow(slot) !== 'open') {
    return routineWindowMessage(slot, routineWindow(slot))
  }

  // Read fresh from the cache: a value captured at render time could be
  // out of date if two steps are tapped quickly.
  const alreadyCompleted = getCompletedSteps(userId).includes(stepId)
  const today = localDateString()

  if (alreadyCompleted) {
    const { error } = await supabase
      .from('routine_step_completions')
      .delete()
      .eq('routine_step_id', stepId)
      .eq('user_id', userId)
      .eq('local_date', today)
    if (error) {
      console.error(error)
      return 'Could not update this step.'
    }
    updateCompletedSteps(userId, (current) => current.filter((id) => id !== stepId))
    return null
  }

  // local_date is sent explicitly: a DB default in the server's timezone
  // can disagree with localDateString()'s 4am local cutoff.
  const { error } = await supabase
    .from('routine_step_completions')
    .upsert(
      { user_id: userId, routine_step_id: stepId, local_date: today },
      { onConflict: 'user_id,routine_step_id,local_date' }
    )
  if (error) {
    console.error(error)
    return routineWindowError(error) || 'Could not complete this step.'
  }
  updateCompletedSteps(userId, (current) => (current.includes(stepId) ? current : [...current, stepId]))
  return null
}

// "Complete morning/night routine". Only a completed NIGHT routine counts
// toward the streak, so this matters, not just the ticks.
export async function completeRoutine(userId, slot, dueSteps) {
  const today = localDateString()
  if (routineWindow(slot) !== 'open') {
    return routineWindowMessage(slot, routineWindow(slot))
  }
  const ticked = getCompletedSteps(userId)
  if (!dueSteps?.length) return 'Nothing is scheduled for this routine today.'
  if (dueSteps.some((s) => !ticked.includes(s.id))) return 'Complete every scheduled step first.'

  const { error } = await supabase
    .from('routine_completions')
    .upsert(
      { user_id: userId, completed_date: today, time_of_day: slot },
      { onConflict: 'user_id,completed_date,time_of_day' }
    )
  if (error) {
    console.error('FINISH ROUTINE ERROR:', error)
    return routineWindowError(error) || 'That didn’t save. Check your connection and try again.'
  }

  updateCache(diaryKeys.completions(userId), (current) =>
    current.some((item) => item.completed_date === today && item.time_of_day === slot)
      ? current
      : [...current, { completed_date: today, time_of_day: slot, completed_at: new Date().toISOString() }]
  )
  return null
}

// Has this routine been completed on this date? Rows from before morning/
// night were split have no time_of_day; they count as night.
export function isRoutineCompleted(completions, slot, date = localDateString()) {
  return (completions || []).some((item) =>
    item.completed_date === date && (item.time_of_day === slot || (slot === 'PM' && !item.time_of_day))
  )
}

// Night-routine dates, for calculateStreaks.
export function nightCompletionDates(completions) {
  return [...new Set(
    (completions || [])
      .filter((item) => item.time_of_day === 'PM' || !item.time_of_day)
      .map((item) => item.completed_date)
      .filter(Boolean)
  )]
}

