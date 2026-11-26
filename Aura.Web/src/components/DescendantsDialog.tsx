import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { listEdges, listNodes, listVocab, updateNode } from '../api/nodes'
import type { NodeSummary } from '../types/nodes'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { StatusBadge } from '@/components/NodeBits'

const DONE = 'Done'

/**
 * After a node is set to Done, offers to set its still-open parent-descendants to Done too.
 * Call `offer(key, status)` after a successful status change and render `dialog` once.
 * Descendants already in a closed status (Done, Merged, Failed, ...) are left alone.
 */
export function useDonePrompt() {
  const qc = useQueryClient()
  const [pending, setPending] = useState<{ key: string; items: NodeSummary[] } | null>(null)

  const offer = async (key: string, status?: string) => {
    if (status?.toLowerCase() !== DONE.toLowerCase()) return
    const [edges, list, vocab] = await Promise.all([
      listEdges(),
      listNodes({ includeClosed: true, includeSnoozed: true, limit: 1000 }),
      qc.fetchQuery({ queryKey: ['vocab'], queryFn: listVocab, staleTime: 5 * 60_000 }),
    ])
    const closed = new Set(vocab.statuses.filter((s) => s.closed).map((s) => s.value.toLowerCase()))
    const byKey = new Map(list.nodes.map((n) => [n.key, n]))
    const kids = new Map<string, string[]>()
    for (const e of edges) if (e.type === 'parent') kids.set(e.to, [...(kids.get(e.to) ?? []), e.from])

    const seen = new Set([key])
    const queue = [key]
    const items: NodeSummary[] = []
    while (queue.length) {
      for (const k of kids.get(queue.shift()!) ?? []) {
        if (seen.has(k)) continue
        seen.add(k); queue.push(k)
        const n = byKey.get(k)
        if (n && !closed.has((n.status ?? '').toLowerCase())) items.push(n)
      }
    }
    if (items.length) setPending({ key, items })
  }

  const apply = useMutation({
    mutationFn: (items: NodeSummary[]) => Promise.all(items.map((n) => updateNode(n.key, { status: DONE }))),
    onSuccess: () => setPending(null),
    onSettled: () => qc.invalidateQueries(),
  })

  const dialog = (
    <Dialog open={pending !== null} onOpenChange={(o) => { if (!o) setPending(null) }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mark descendants as Done?</DialogTitle>
          <DialogDescription>
            <span className="font-mono">{pending?.key}</span> is Done, but {pending?.items.length} of its descendants {pending?.items.length === 1 ? 'is' : 'are'} still open.
          </DialogDescription>
        </DialogHeader>
        <ul className="max-h-64 space-y-1 overflow-y-auto text-sm">
          {pending?.items.map((n) => (
            <li key={n.key} className="flex items-center gap-2">
              <span className="font-mono text-xs text-muted-foreground">{n.key}</span>
              <span className="min-w-0 flex-1 truncate">{n.title}</span>
              <StatusBadge status={n.status} />
            </li>
          ))}
        </ul>
        {apply.error && <p className="text-sm text-destructive">{(apply.error as Error).message}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => setPending(null)}>Leave as they are</Button>
          <Button disabled={apply.isPending} onClick={() => pending && apply.mutate(pending.items)}>Set all to Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )

  return { offer, dialog }
}
