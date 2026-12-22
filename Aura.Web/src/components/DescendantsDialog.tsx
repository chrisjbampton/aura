import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { getWorkTree, listVocab, updateNode } from '../api/nodes'
import type { TreeNode } from '../types/nodes'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { StatusBadge } from '@/components/NodeBits'
import { UnsortedWarning } from '@/components/proposals/UnsortedWarning'
import { openDescendants, splitUnsorted } from '@/lib/unsorted'

const DONE = 'Done'

/**
 * After a node is set to Done, offers to set its still-open parent-descendants to Done too.
 * Call `offer(key, status)` after a successful status change and render `dialog` once.
 * Descendants already in a closed status (Done, Merged, Failed, ...) are left alone, and Proposed ones are warned
 * about and never closed in bulk: each needs sorting.
 */
export function useDonePrompt() {
  const qc = useQueryClient()
  const [pending, setPending] = useState<{ key: string; items: TreeNode[] } | null>(null)

  const offer = async (key: string, status?: string) => {
    if (status?.toLowerCase() !== DONE.toLowerCase()) return
    // The node's own tree, rather than a list of every node, which is cut off in a large database.
    const [tree, vocab] = await Promise.all([
      getWorkTree(key),
      qc.fetchQuery({ queryKey: ['vocab'], queryFn: listVocab, staleTime: 5 * 60_000 }),
    ])
    const items = openDescendants(tree, vocab.statuses.filter((s) => s.closed).map((s) => s.value))
    if (items.length) setPending({ key, items })
  }

  const apply = useMutation({
    mutationFn: (items: TreeNode[]) => Promise.all(items.map((n) => updateNode(n.key, { status: DONE }))),
    onSuccess: () => setPending(null),
    onSettled: () => qc.invalidateQueries(),
  })

  const { open, unsorted } = splitUnsorted(pending?.items ?? [])

  const dialog = (
    <Dialog open={pending !== null} onOpenChange={(o) => { if (!o) setPending(null) }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{open.length ? 'Mark descendants as Done?' : 'Proposals not sorted'}</DialogTitle>
          <DialogDescription>
            <span className="font-mono">{pending?.key}</span> is Done, but {pending?.items.length} of its descendants {pending?.items.length === 1 ? 'is' : 'are'} still open.
          </DialogDescription>
        </DialogHeader>
        <UnsortedWarning items={unsorted} />
        <ul className="max-h-64 space-y-1 overflow-y-auto text-sm">
          {open.map((n) => (
            <li key={n.key} className="flex items-center gap-2">
              <span className="font-mono text-xs text-muted-foreground">{n.key}</span>
              <span className="min-w-0 flex-1 truncate">{n.title}</span>
              <StatusBadge status={n.status} />
            </li>
          ))}
        </ul>
        {apply.error && <p className="text-sm text-destructive">{(apply.error as Error).message}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => setPending(null)}>{open.length ? 'Leave as they are' : 'Close'}</Button>
          {open.length > 0 && (
            <Button disabled={apply.isPending} onClick={() => apply.mutate(open)}>
              {unsorted.length ? 'Set the others to Done' : 'Set all to Done'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )

  return { offer, dialog }
}
