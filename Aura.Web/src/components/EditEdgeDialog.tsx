import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { addEdge, listVocab, removeEdge } from '../api/nodes'
import { Button } from '@/components/ui/button'
import { Combobox } from '@/components/ui/combobox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Warnings } from '@/components/NodeBits'

export type EdgeRef = { from: string; type: string; to: string }

/** Edit a relation "from type to": change its type, or remove it. */
export function EditEdgeDialog({ edge, onClose }: { edge: EdgeRef | null; onClose: () => void }) {
  const qc = useQueryClient()
  const [type, setType] = useState('')
  const [warnings, setWarnings] = useState<string[]>()
  const { data: vocab } = useQuery({ queryKey: ['vocab'], queryFn: listVocab, staleTime: 5 * 60_000, enabled: edge !== null })

  useEffect(() => { setType(edge?.type ?? ''); setWarnings(undefined) }, [edge])

  const save = useMutation({
    // Add the new relation before removing the old one so a failure never loses the link.
    mutationFn: async () => {
      if (!edge) return
      const res = await addEdge(edge.from, type.trim(), edge.to)
      await removeEdge(edge.from, edge.type, edge.to)
      return res
    },
    onSuccess: (res) => {
      qc.invalidateQueries()
      if (res?.warnings?.length) setWarnings(res.warnings); else onClose()
    },
  })
  const remove = useMutation({
    mutationFn: () => removeEdge(edge!.from, edge!.type, edge!.to),
    onSuccess: () => { qc.invalidateQueries(); onClose() },
  })

  const error = (save.error ?? remove.error) as Error | null
  const changed = type.trim() !== '' && type.trim() !== edge?.type

  return (
    <Dialog open={edge !== null} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit link</DialogTitle>
          <DialogDescription>
            <span className="font-mono">{edge?.from}</span> <span className="font-semibold">{edge?.type}</span> <span className="font-mono">{edge?.to}</span>
          </DialogDescription>
        </DialogHeader>
        <label className="block text-xs text-muted-foreground">Relation
          <Combobox value={type} onChange={setType} options={(vocab?.relations ?? []).map((r) => r.value)} />
        </label>
        <Warnings items={warnings} />
        {error && <p className="text-sm text-destructive">{error.message}</p>}
        <DialogFooter>
          <Button variant="outline" className="mr-auto text-destructive" disabled={remove.isPending} onClick={() => remove.mutate()}>Remove link</Button>
          <Button variant="outline" onClick={onClose}>{warnings ? 'Close' : 'Cancel'}</Button>
          {!warnings && <Button disabled={!changed || save.isPending} onClick={() => save.mutate()}>Save</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
