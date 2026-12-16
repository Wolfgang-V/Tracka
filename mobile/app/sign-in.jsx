import { useState } from 'react'
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native'
import { Redirect } from 'expo-router'

import { supabase } from '../src/supabase'
import { useUserId } from '../src/session'

export default function SignIn() {
  const userId = useUserId()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  if (userId) return <Redirect href="/" />

  async function signIn() {
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    })
    if (error) setError(error.message)
    setBusy(false)
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-wash"
    >
      <View className="flex-1 justify-center px-6">
        <Text className="text-3xl font-bold text-navy mb-1">
          Tracka<Text className="text-blue">+</Text>
        </Text>
        <Text className="text-sm text-muted mb-8">Sign in to your routine.</Text>

        <TextInput
          value={email}
          onChangeText={setEmail}
          placeholder="Email"
          placeholderTextColor="#9AA8BD"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          className="rounded-2xl bg-white px-4 py-4 mb-3 text-[15px] text-navy"
        />
        <TextInput
          value={password}
          onChangeText={setPassword}
          placeholder="Password"
          placeholderTextColor="#9AA8BD"
          autoCapitalize="none"
          secureTextEntry
          onSubmitEditing={signIn}
          className="rounded-2xl bg-white px-4 py-4 mb-4 text-[15px] text-navy"
        />

        {error ? <Text className="text-[13px] text-[#E86A5C] mb-3">{error}</Text> : null}

        <Pressable
          onPress={signIn}
          disabled={busy || !email || !password}
          className={`rounded-2xl py-4 items-center ${busy || !email || !password ? 'bg-[#A9BEEF]' : 'bg-blue'}`}
        >
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text className="text-white font-bold text-[15px]">Sign in</Text>
          )}
        </Pressable>

        <Text className="text-xs text-muted mt-6 text-center">
          No account yet? Sign up at trackaplus.app for now.
        </Text>
      </View>
    </KeyboardAvoidingView>
  )
}
