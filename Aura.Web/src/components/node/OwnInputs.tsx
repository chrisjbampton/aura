import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { listNodes } from '@/api/nodes'
import { NodeAnchor } from '@/components/NodeAnchor'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import type { EdgePeer, NodeFull } from '@/types/nodes'

const SEPARATOR = '  '

/** Artifacts with a kind, as "KEY  title (kind)", so that typing part of either finds one. */
function useArtifactOptions(enabled: boolean) {
  const { data } = useQuery({
    queryKey: ['artifact-options'],
    queryFn: () => listNodes({ type: 'doc,link', includeClosed: true, full: true, limit: 1000 }),
    enabled,
  })
  return ((data?.nodes ?? []) as NodeFull[])
    .filter((n) => typeof n.properties?.kind === 'string')
    .map((n) => `${n.key}${SEPARATOR}${n.title} (${n.properties!.kind as string})`)
}

/** The inputs set on this node itself: add one by key or search, or take one away. */
export function OwnInputs({ inputs, onAdd, onRemove }: {
  inputs: EdgePeer[]
  onAdd: (key: string) => void
  onRemove: (key: string) => void
}) {
  const [adding, setAdding] = useState(false)
  const [value, setValue] = useState('')
  const options = useArtifactOptions(adding)
  const key = value.split(SEPARATOR)[0].trim()

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">Inputs set here</span>
        <Button size="sm" variant="ghost" onClick={() => { setAdding(!adding); setValue('') }}>{adding ? 'Cancel' : 'Add input'}</Button>
      </div>
      {inputs.map((e) => (
        <div key={e.key} className="flex items-center gap-2 text-sm">
          <NodeAnchor nodeKey={e.key} className="min-w-0 flex-1 truncate hover:underline">
            <span className="mr-1 font-mono text-xs text-muted-foreground">{e.key}</span>{e.title}
          </NodeAnchor>
          <button type="button" aria-label={`Remove input ${e.key}`} className="text-xs text-muted-foreground hover:text-destructive" onClick={() => onRemove(e.key)}>remove</button>
        </div>
      ))}
      {adding && (
        <form className="flex gap-2" onSubmit={(ev) => { ev.preventDefault(); if (key) { onAdd(key); setValue(''); setAdding(false) } }}>
          <Combobox value={value} onChange={setValue} options={options} placeholder="artifact key or title" className="flex-1" autoFocus />
          <Button type="submit" size="sm" disabled={!key}>Add</Button>
        </form>
      )}
    </div>
  )
}
