import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { Redirect } from 'expo-router'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { supabase } from '../src/supabase'
import { useUserId } from '../src/session'
// Shared with the web app — one copy of the rules, no duplication:
// what's due today, the 2pm/5pm windows, ticking, completing, streaks.
import { useCompletedSteps } from '../../src/data/routine'
import { useProgressCompletions } from '../../src/data/diary'
import {
  useTodayPlan, toggleStep, completeRoutine, isRoutineCompleted, nightCompletionDates,
} from '../../src/data/today'
import { localDateString } from '../../src/lib/core/planNight'
import { routineWindow } from '../../src/lib/core/routineWindows'
import { calculateStreaks } from '../../src/lib/core/skinReport'

function Step({ step, done, locked, onToggle }) {
  const title = [step.brand, step.name].filter(Boolean).join(' ') || 'Step'
  return (
    <Pressable
      onPress={onToggle}
      disabled={locked}
      className={`flex-row items-center gap-3 rounded-2xl bg-white px-4 py-4 mb-2 ${locked && !done ? 'opacity-50' : ''}`}
    >
      <View
        className={`h-6 w-6 items-center justify-center rounded-full border-2 ${
          done ? 'border-blue bg-blue' : 'border-line'
        }`}
      >
        {done ? <Text className="text-white text-xs font-bold">✓</Text> : null}
      </View>
      <Text className={`flex-1 text-[15px] ${done ? 'text-muted line-through' : 'text-navy'}`}>
        {title}
      </Text>
    </Pressable>
  )
}

// One routine. Outside its window (morning after 2pm, night before 5pm) the
// steps lock as they are and the complete button goes, like on the web.
function Slot({ label, slot, steps, completed, finished, open, busy, onToggle, onComplete }) {
  if (!steps.length) return null
  const done = steps.filter((s) => completed.includes(s.id)).length
  const locked = finished || !open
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
          locked={locked}
          onToggle={() => onToggle(step.id, slot)}
        />
      ))}
      {finished ? (
        <View className="mt-2 rounded-2xl bg-white py-4 items-center">
          <Text className="text-blue font-bold text-[15px]">✓ {label} routine complete</Text>
        </View>
      ) : open ? (
        <Pressable
          onPress={() => onComplete(slot, steps)}
          disabled={busy}
          className={`mt-2 rounded-2xl py-4 items-center ${done < steps.length || busy ? 'bg-[#A9BEEF]' : 'bg-blue'}`}
        >
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text className="text-white font-bold text-[15px]">Complete {label.toLowerCase()} routine</Text>
          )}
        </Pressable>
      ) : null}
    </View>
  )
}

export default function Today() {
  const userId = useUserId()
  const insets = useSafeAreaInsets()
  const { amPlan, nightPlan, amSteps, pmSteps, ready } = useTodayPlan(userId)
  const { completedSteps } = useCompletedSteps(userId)
  const { progressCompletions } = useProgressCompletions(userId)
  const [message, setMessage] = useState(null)
  const [completing, setCompleting] = useState(null)

  // Re-check the 2pm/5pm windows every 30s so an open screen flips over.
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30000)
    return () => clearInterval(id)
  }, [])

  if (!userId) return <Redirect href="/sign-in" />

  async function onToggle(stepId, slot) {
    setMessage(await toggleStep(userId, stepId, slot))
  }

  async function onComplete(slot, steps) {
    setCompleting(slot)
    setMessage(await completeRoutine(userId, slot, steps))
    setCompleting(null)
  }

  if (!ready) {
    return (
      <View className="flex-1 items-center justify-center bg-wash">
        <ActivityIndicator color="#2554EB" />
      </View>
    )
  }

  const today = localDateString(now)
  const streak = calculateStreaks(nightCompletionDates(progressCompletions), today, '', '').current
  const nothingYet = !amSteps.length && !pmSteps.length

  return (
    <ScrollView
      className="flex-1 bg-wash"
      contentContainerStyle={{ padding: 20, paddingTop: insets.top + 16, paddingBottom: 40 }}
    >
      <Text className="text-2xl font-bold text-navy mb-1">
        Tracka<Text className="text-blue">+</Text>
      </Text>
      <View className="flex-row items-baseline justify-between mb-7">
        <Text className="text-sm text-muted">Today</Text>
        <Text className="text-sm font-semibold text-navy">
          🔥 {streak} {streak === 1 ? 'day' : 'days'}
        </Text>
      </View>

      {message ? (
        <Pressable onPress={() => setMessage(null)} className="mb-4 rounded-2xl bg-white px-4 py-3">
          <Text className="text-[13px] text-navy">{message}</Text>
        </Pressable>
      ) : null}

      {nothingYet ? (
        <View className="rounded-2xl bg-white p-5">
          <Text className="text-navy text-[15px] mb-1">No routine yet</Text>
          <Text className="text-muted text-sm">
            Build one in the web app and it will show up here.
          </Text>
        </View>
      ) : (
        <>
          <Slot
            label="Morning" slot="AM" steps={amPlan.steps} completed={completedSteps}
            finished={isRoutineCompleted(progressCompletions, 'AM', today)}
            open={routineWindow('AM', now) === 'open'} busy={completing === 'AM'}
            onToggle={onToggle} onComplete={onComplete}
          />
          <Slot
            label="Night" slot="PM" steps={nightPlan.steps} completed={completedSteps}
            finished={isRoutineCompleted(progressCompletions, 'PM', today)}
            open={routineWindow('PM', now) === 'open'} busy={completing === 'PM'}
            onToggle={onToggle} onComplete={onComplete}
          />
        </>
      )}

      <Pressable onPress={() => supabase.auth.signOut()} className="mt-4 self-start">
        <Text className="text-xs text-muted underline">Sign out</Text>
      </Pressable>
    </ScrollView>
  )
}
