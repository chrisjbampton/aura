import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createNode, listVocab } from '../api/nodes'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Combobox } from '@/components/ui/combobox'
import { Warnings } from '@/components/NodeBits'

const DEFAULTS = { type: 'task', title: '', status: 'Pending' }

/** Modal for creating a node. With `parentKey` the new node is created as that node's child. */
export function NewNodeDialog({ open, onOpenChange, parentKey, onCreated }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  parentKey?: string
  onCreated?: (key: string) => void
}) {
  const qc = useQueryClient()
  const [form, setForm] = useState(DEFAULTS)
  const [warnings, setWarnings] = useState<string[]>()
  const { data: vocab } = useQuery({ queryKey: ['vocab'], queryFn: listVocab, staleTime: 5 * 60_000, enabled: open })

  useEffect(() => { if (open) { setForm(DEFAULTS); setWarnings(undefined) } }, [open, parentKey])

  const create = useMutation({
    mutationFn: () => createNode({
      type: form.type.trim(), title: form.title.trim(), status: form.status.trim() || undefined, parentKey,
    }),
    onSuccess: (r) => {
      qc.invalidateQueries()
      onCreated?.(r.key)
      // Unknown type/status is saved with a warning; keep the dialog open so it's seen.
      if (r.warnings?.length) setWarnings(r.warnings); else onOpenChange(false)
    },
  })

  const valid = form.title.trim() && form.type.trim()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{parentKey ? 'New child node' : 'New node'}</DialogTitle>
          {parentKey && <DialogDescription>Child of <span className="font-mono">{parentKey}</span></DialogDescription>}
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(e) => { e.preventDefault(); if (valid && !warnings) create.mutate() }}
        >
          <label className="block text-xs text-muted-foreground">Title
            <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} autoFocus />
          </label>
          <div className="flex gap-3">
            <label className="flex-1 text-xs text-muted-foreground">Type
              <Combobox value={form.type} onChange={(v) => setForm({ ...form, type: v })} options={(vocab?.types ?? []).map((t) => t.value)} />
            </label>
            <label className="flex-1 text-xs text-muted-foreground">Status
              <Combobox value={form.status} onChange={(v) => setForm({ ...form, status: v })}
                options={(vocab?.statuses ?? []).filter((s) => !s.appliesTo || s.appliesTo === form.type).map((s) => s.value)} />
            </label>
          </div>
          <Warnings items={warnings} />
          {create.error && <p className="text-sm text-destructive">{(create.error as Error).message}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{warnings ? 'Close' : 'Cancel'}</Button>
            {!warnings && <Button type="submit" disabled={!valid || create.isPending}>Create</Button>}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
