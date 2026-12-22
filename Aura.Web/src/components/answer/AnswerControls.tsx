import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { answerNode } from '@/api/nodes'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { answerOptions, type AnswerKind } from '@/lib/attention'
import type { AnswerBody } from '@/types/nodes'

/** Answering something that is waiting on the person: a decision on a gate, or the answer to a question. */
export function AnswerControls({ node, kind, onAnswered }: {
  node: { key: string; properties?: Record<string, unknown> }
  kind: AnswerKind
  onAnswered?: () => void
}) {
  const qc = useQueryClient()
  const [text, setText] = useState('')
  const send = useMutation({
    mutationFn: (body: AnswerBody) => answerNode(node.key, body),
    onSuccess: async () => { setText(''); await qc.invalidateQueries(); onAnswered?.() },
  })
  const { options, recommended } = answerOptions(node)
  const note = text.trim() || undefined

  return (
    <div className="space-y-2">
      {kind === 'question' && options.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {options.map((o) => (
            <Button key={o} size="sm" variant={o === recommended ? 'default' : 'outline'} disabled={send.isPending}
              className="h-auto whitespace-normal text-left" onClick={() => send.mutate({ answer: o })}>
              {o}{o === recommended && <span className="ml-1.5 text-xs opacity-70">(recommended)</span>}
            </Button>
          ))}
        </div>
      )}
      <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} className="bg-background text-sm"
        aria-label={kind === 'gate' ? `Note on ${node.key}` : `Answer to ${node.key}`}
        placeholder={kind === 'gate' ? 'Note (required to request changes)' : options.length ? 'Or answer in your own words' : 'Your answer'} />
      <div className="flex flex-wrap items-center gap-2">
        {kind === 'gate' ? (
          <>
            <Button size="sm" disabled={send.isPending} onClick={() => send.mutate({ decision: 'approved', note })}>Approve</Button>
            <Button size="sm" variant="outline" disabled={send.isPending || !note}
              onClick={() => send.mutate({ decision: 'changes', note })}>Request changes</Button>
          </>
        ) : (
          <Button size="sm" variant="outline" disabled={send.isPending || !note} onClick={() => send.mutate({ answer: text.trim() })}>Answer</Button>
        )}
        {send.error && <span className="text-xs text-destructive">{(send.error as Error).message}</span>}
      </div>
    </div>
  )
}
