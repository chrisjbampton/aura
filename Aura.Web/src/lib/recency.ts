// "The last day", and the view options that are remembered between visits.
import { useState } from 'react'

const DAY_MS = 24 * 60 * 60 * 1000

/** The start of the last 24 hours, as the API wants it. */
export const since = (now = Date.now()) => new Date(now - DAY_MS).toISOString()

export function useStoredFlag(key: string): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => {
    try { return localStorage.getItem(key) === 'true' } catch { return false }
  })
  return [on, (next) => {
    setOn(next)
    try { localStorage.setItem(key, String(next)) } catch { /* storage unavailable */ }
  }]
}
