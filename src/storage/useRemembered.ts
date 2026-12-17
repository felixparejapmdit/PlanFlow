import { useEffect, useState } from 'react'

/** A choice that stays on the device. Some browsers refuse storage altogether, and the app should still work then. */
export function useRemembered<Choice extends string>(key: string, first: Choice) {
  const [choice, setChoice] = useState<Choice>(() => {
    try {
      return (localStorage.getItem(key) as Choice | null) ?? first
    } catch {
      return first
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, choice)
    } catch {
      // The choice still works until the page closes.
    }
  }, [choice])
  return [choice, setChoice] as const
}
