// When each routine can be ticked, in the phone's local time.
// Pure functions (no React, no Supabase) so they carry over to the Expo app.
//
//   Morning: 4am → 2pm.  After 2pm it locks: ticks stay as they are.
//   Night:   5pm → 4am.  Before 5pm it hasn't opened yet.
//
// 4am is where the app's day rolls over (localDateString in planNight.js),
// so the night window runs to the end of the same "day".
// The database enforces the same windows (migration 20261212062522,
// routine_window_state()) so a changed phone clock can't get round them.

export const AM_CLOSES_HOUR = 14
export const PM_OPENS_HOUR = 17
const DAY_STARTS_HOUR = 4

// 'open' | 'closed' (morning, after 2pm) | 'notYet' (night, before 5pm)
export function routineWindow(slot, now = new Date()) {
  const hour = now.getHours()
  // Hours since the day started at 4am: 0 = 4am, 10 = 2pm, 13 = 5pm.
  const sinceDayStart = (hour - DAY_STARTS_HOUR + 24) % 24

  if (slot === 'AM') {
    return sinceDayStart < AM_CLOSES_HOUR - DAY_STARTS_HOUR ? 'open' : 'closed'
  }
  return sinceDayStart >= PM_OPENS_HOUR - DAY_STARTS_HOUR ? 'open' : 'notYet'
}

export function routineWindowMessage(slot, state) {
  if (state === 'closed') return 'Morning routine closed at 2pm. See you tomorrow morning.'
  if (state === 'notYet') return 'Night routine opens at 5pm.'
  return null
}
