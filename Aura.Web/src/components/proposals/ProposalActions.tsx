// The form that sorts one proposal: choose accept, merge or reject, give what it needs, and write it.
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { listVocab } from '@/api/nodes'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import {
  acceptProposal, destinations, duplicates, mergedStatus, mergeProposal, rejectedStatus, rejectProposal, type Choice,
} from '@/lib/proposals'
import type { WorkModel } from '@/lib/workstream'
import type { TreeNode } from '@/types/nodes'

type Action = 'accept' | 'merge' | 'reject'

const LABELS: Record<Action, string> = { accept: 'Accept', merge: 'Merge', reject: 'Reject' }

function NodeSelect({ label, empty = `${label}…`, value, onChange, choices }: {
  label: string
  /** What the unchosen option reads, where choosing nothing means something. */
  empty?: string
  value: string
  onChange: (key: string) => void
  choices: Choice[]
}) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}
      className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
      <option value="">{empty}</option>
      {choices.map(({ node, depth }) => (
        <option key={node.key} value={node.key}>{'\u00a0\u00a0'.repeat(depth)}{node.key} · {node.title}</option>
      ))}
    </select>
  )
}

export function ProposalActions({ model, proposal }: { model: WorkModel; proposal: TreeNode }) {
  const qc = useQueryClient()
  const { data: vocab } = useQuery({ queryKey: ['vocab'], queryFn: listVocab, staleTime: 5 * 60_000 })
  const [action, setAction] = useState<Action>()
  const [target, setTarget] = useState('')
  const [why, setWhy] = useState('')
  const closeAs = vocab && action && action !== 'accept'
    ? (action === 'merge' ? mergedStatus : rejectedStatus)(vocab, proposal.type)
    : undefined

  const apply = useMutation({
    mutationFn: () => {
      if (action === 'accept') return acceptProposal(proposal.key, target, why)
      if (action === 'merge') return mergeProposal(proposal.key, target, closeAs!, why)
      return rejectProposal(proposal.key, closeAs!, why)
    },
    // Also after a failure, as the first of two writes may have gone through.
    onSettled: () => qc.invalidateQueries(),
  })

  const choose = (next: Action) => { setAction(next === action ? undefined : next); setTarget(''); setWhy(''); apply.reset() }
  const ready = action === 'accept' ? true :action === 'merge' ? !!target && !!closeAs : !!why.trim() && !!closeAs

  return (
    <div className="space-y-2">
      <div className="flex gap-1">
        {(Object.keys(LABELS) as Action[]).map((a) => (
          <Button key={a} type="button" size="sm" variant={a === action ? 'default' : 'outline'} className="h-6 px-2 text-xs"
            aria-label={`${LABELS[a]} ${proposal.key}`} aria-pressed={a === action} onClick={() => choose(a)}>
            {LABELS[a]}
          </Button>
        ))}
      </div>
      {action && (
        <form className="max-w-2xl space-y-2" onSubmit={(e) => { e.preventDefault(); if (ready) apply.mutate() }}>
          {action === 'accept' && <NodeSelect label="Move under" empty="Keep where it is (or move under…)" value={target} onChange={setTarget} choices={destinations(model, proposal)} />}
          {action === 'merge' && <NodeSelect label="Duplicate of" value={target} onChange={setTarget} choices={duplicates(model, proposal)} />}
          <Textarea rows={2} value={why} onChange={(e) => setWhy(e.target.value)} aria-label={`Why, for ${proposal.key}`}
            placeholder={action === 'reject' ? 'Reason (required)' : 'Why (optional)'} />
          <div className="flex items-center gap-2">
            <Button type="submit" size="sm" disabled={!ready || apply.isPending}>{LABELS[action]}</Button>
            {closeAs && <span className="text-xs text-muted-foreground">Closes it as {closeAs}.</span>}
          </div>
          {apply.error && <p className="text-sm text-destructive">{(apply.error as Error).message}</p>}
        </form>
      )}
    </div>
  )
}
