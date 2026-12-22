import { useState } from 'react'
import { Button } from '@/components/ui/button'

/** A command to take away. */
export function CopyBlock({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<'Copy' | 'Copied' | 'Select it and copy'>('Copy')
  const copy = () => (navigator.clipboard?.writeText(text) ?? Promise.reject(new Error('no clipboard')))
    .then(() => setState('Copied'), () => setState('Select it and copy'))
  return (
    <div className="flex items-start gap-2">
      <pre className="min-w-0 flex-1 whitespace-pre-wrap break-all rounded-md border border-border bg-muted p-2 font-mono text-xs">{text}</pre>
      <Button size="sm" variant="outline" onClick={copy} aria-label={`Copy ${label}`}>{state}</Button>
    </div>
  )
}
