import { useMemo } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { Redirect } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { supabase } from '../src/supabase'
import { useUserId } from '../src/session'
// Shared with the web app — one copy, no duplication.
import { useRoutines, useCompletedSteps } from '../../src/data/routine'
import { localDateString } from '../../src/lib/core/planNight'

function Step({ step, done, onToggle }) {
  const product = step.user_products?.products
  const title = product ? `${product.brand ?? ''} ${product.name ?? ''}`.trim() : step.step_name
  return (
    <Pressable
      onPress={onToggle}
      className="flex-row items-center gap-3 rounded-2xl bg-white px-4 py-4 mb-2"
    >
      <View
        className={`h-6 w-6 items-center justify-center rounded-full border-2 ${
          done ? 'border-blue bg-blue' : 'border-line'
        }`}
      >
        {done ? <Text className="text-white text-xs font-bold">✓</Text> : null}
      </View>
      <View className="flex-1">
        <Text className={`text-[15px] ${done ? 'text-muted line-through' : 'text-navy'}`}>
          {title || 'Step'}
        </Text>
        {product && step.step_name ? (
          <Text className="text-xs text-muted mt-0.5">{step.step_name}</Text>
        ) : null}
      </View>
    </Pressable>
  )
}

function Slot({ label, steps, completed, onToggle }) {
  if (!steps.length) return null
  const done = steps.filter((s) => completed.includes(s.id)).length
  return (
    <View className="mb-7">
      <View className="flex-row items-baseline justify-between mb-2">
        <Text className="text-lg font-semibold text-navy">{label}</Text>
        <Text className="text-xs text-muted">{done} of {steps.length}</Text>
      </View>
      {steps.map((step) => (
        <Step
          key={step.id}
          step={step}
          done={completed.includes(step.id)}
          onToggle={() => onToggle(step.id, completed.includes(step.id))}
        />
      ))}
    </View>
  )
}

export default function Today() {
  const userId = useUserId()
  const insets = useSafeAreaInsets()
  const { amSteps, pmSteps, routinesReady } = useRoutines(userId)
  const { completedSteps, setCompletedSteps } = useCompletedSteps(userId)
  const date = useMemo(() => localDateString(), [])

  if (!userId) return <Redirect href="/sign-in" />

  // Optimistic: flip it in the cache, then write. On failure put it back.
  async function toggle(stepId, isDone) {
    setCompletedSteps((current) =>
      isDone ? current.filter((id) => id !== stepId) : [...current, stepId]
    )
    const query = isDone
      ? supabase
          .from('routine_step_completions')
          .delete()
          .eq('user_id', userId)
          .eq('routine_step_id', stepId)
          .eq('local_date', date)
      : supabase
          .from('routine_step_completions')
          .upsert(
            { user_id: userId, routine_step_id: stepId, local_date: date },
            { onConflict: 'user_id,routine_step_id,local_date' }
          )
    const { error } = await query
    if (error) {
      setCompletedSteps((current) =>
        isDone ? [...current, stepId] : current.filter((id) => id !== stepId)
      )
    }
  }

  if (!routinesReady) {
    return (
      <View className="flex-1 items-center justify-center bg-wash">
        <ActivityIndicator color="#2554EB" />
      </View>
    )
  }

  const nothingYet = !amSteps.length && !pmSteps.length

  return (
    <ScrollView
      className="flex-1 bg-wash"
      contentContainerStyle={{ padding: 20, paddingTop: insets.top + 16, paddingBottom: 40 }}
    >
      <Text className="text-2xl font-bold text-navy mb-1">
        Tracka<Text className="text-blue">+</Text>
      </Text>
      <Text className="text-sm text-muted mb-7">Today</Text>

      {nothingYet ? (
        <View className="rounded-2xl bg-white p-5">
          <Text className="text-navy text-[15px] mb-1">No routine yet</Text>
          <Text className="text-muted text-sm">
            Build one in the web app and it will show up here.
          </Text>
        </View>
      ) : (
        <>
          <Slot label="Morning" steps={amSteps} completed={completedSteps} onToggle={toggle} />
          <Slot label="Night" steps={pmSteps} completed={completedSteps} onToggle={toggle} />
        </>
      )}

      <Pressable onPress={() => supabase.auth.signOut()} className="mt-4 self-start">
        <Text className="text-xs text-muted underline">Sign out</Text>
      </Pressable>
    </ScrollView>
  )
}
