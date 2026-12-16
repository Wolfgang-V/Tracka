// The React Native stand-in for src/lib/supabase.js. Metro redirects every
// shared import of that file here (see metro.config.js), so src/data/* and
// anything else in the shared source works unchanged.
import 'react-native-url-polyfill/auto'
import { AppState } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { createClient } from '@supabase/supabase-js'

const url = process.env.EXPO_PUBLIC_SUPABASE_URL
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY

if (!url || !anonKey) {
  throw new Error(
    'Missing EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY. Copy .env.example to .env.'
  )
}

export const supabase = createClient(url, anonKey, {
  auth: {
    storage: AsyncStorage,
    persistSession: true,
    autoRefreshToken: true,
    // There is no address bar on a phone; password reset arrives as a
    // trackaplus:// deep link instead.
    detectSessionInUrl: false,
  },
})

// Supabase only refreshes the token while the app is in the foreground;
// without this a session goes stale when the phone sleeps.
AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh()
  else supabase.auth.stopAutoRefresh()
})

// The web client exports this for the password-reset flow. Native reads the
// deep link instead, so there is never a URL marker to find.
export const OPENED_FROM_RECOVERY_LINK = false
