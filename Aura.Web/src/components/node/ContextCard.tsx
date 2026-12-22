import { useState } from 'react'
import { Markdown } from '@/components/Markdown'
import { HandedContext } from '@/components/node/HandedContext'
import { OwnInputs } from '@/components/node/OwnInputs'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import type { Draft } from '@/lib/useDraft'
import type { EdgePeer } from '@/types/nodes'

/** A node's own context and inputs, editable, and what they add up to with everything above it. */
export function ContextCard({ nodeKey, draft, saving, onSave, inputs, onAddInput, onRemoveInput, pollMs }: {
  nodeKey: string
  draft: Draft
  saving: boolean
  /** Calls back once saved. */
  onSave: (done: () => void) => void
  /** The 'context-input' relations of this node. */
  inputs: EdgePeer[]
  onAddInput: (key: string) => void
  onRemoveInput: (key: string) => void
  pollMs: number
}) {
  const [editing, setEditing] = useState(false)
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm">Context</CardTitle>
        {editing
          ? <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => { draft.discard(); setEditing(false) }}>Cancel</Button>
              <Button size="sm" disabled={saving} onClick={() => onSave(() => setEditing(false))}>Save</Button>
            </div>
          : <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>Edit</Button>}
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          Guidance for agents working this node and everything under it. Written by you and the orchestrator; agents only read it.
        </p>
        {editing
          ? <Textarea aria-label="Context" value={draft.value} onChange={(e) => draft.set(e.target.value)} rows={8} className="font-mono text-xs" />
          : draft.value.trim()
            ? <Markdown linkNodeKeys>{draft.value}</Markdown>
            : <p className="text-sm text-muted-foreground">None of its own.</p>}
        <OwnInputs inputs={inputs} onAdd={onAddInput} onRemove={onRemoveInput} />
        <HandedContext nodeKey={nodeKey} pollMs={pollMs} />
      </CardContent>
    </Card>
  )
}
