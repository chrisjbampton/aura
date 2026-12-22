import { useState } from 'react'
import { AnswerControls } from '@/components/answer/AnswerControls'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { question, type AnswerKind } from '@/lib/attention'

/** A button that answers an item on the spot, without opening its node. */
export function AnswerDialog({ node, kind }: {
  node: { key: string; title: string; status?: string; properties?: Record<string, unknown> }
  kind: AnswerKind
}) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" className="h-6 bg-orange-600 px-2 text-xs text-white hover:bg-orange-700">{kind === 'gate' ? 'Review' : 'Answer'}</Button>
      </DialogTrigger>
      <DialogContent className="text-left">
        <DialogTitle>{node.title}</DialogTitle>
        <DialogDescription>{question(node) ?? (kind === 'gate' ? 'This gate needs your decision.' : 'This is waiting for your answer.')}</DialogDescription>
        <AnswerControls node={node} kind={kind} onAnswered={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}
