// A form field over server data that may be refreshed while the user is editing it.
import { useState } from 'react'

export interface Draft {
  value: string
  set: (value: string) => void
  /** The user has changed it and not saved. */
  dirty: boolean
  /** What the server held when the user started editing: compare with this to see what they changed. */
  base: string
  /** The server's value moved on while the user was editing. */
  overtaken: boolean
  discard: () => void
  /** The given value has been saved and the server data reloaded (which may have tidied it up). */
  saved: (sent: string) => void
}

export function useDraft(server: string): Draft {
  const [edit, setEdit] = useState<{ value: string; base: string }>()
  // Nothing left to protect once the two agree, so follow the server again.
  if (edit && edit.value === server) setEdit(undefined)

  return {
    value: edit?.value ?? server,
    set: (value) => setEdit((e) => (value === server ? undefined : { value, base: e?.base ?? server })),
    dirty: edit !== undefined,
    base: edit?.base ?? server,
    overtaken: edit !== undefined && edit.base !== server,
    discard: () => setEdit(undefined),
    saved: (sent) => setEdit((e) => (!e || e.value === sent ? undefined : { value: e.value, base: sent })),
  }
}
