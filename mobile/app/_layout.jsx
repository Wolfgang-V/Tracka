import { useEffect, useState } from 'react'
import { Stack } from 'expo-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { ActivityIndicator, View } from 'react-native'

import '../global.css'
import { supabase } from '../src/supabase'
import { queryClient } from '../../src/data/queryClient'
import { SessionContext } from '../src/session'

export default function RootLayout() {
  const [session, setSession] = useState(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    // getSession() reads the stored token without a network call, so the
    // app doesn't flash the sign-in screen at someone already signed in.
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setReady(true)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => setSession(next))
    return () => sub.subscription.unsubscribe()
  }, [])

  if (!ready) {
    return (
      <View className="flex-1 items-center justify-center bg-wash">
        <ActivityIndicator color="#2554EB" />
      </View>
    )
  }

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <SessionContext.Provider value={session}>
          <StatusBar style="dark" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#F5F8FC' } }} />
        </SessionContext.Provider>
      </QueryClientProvider>
    </SafeAreaProvider>
  )
}
