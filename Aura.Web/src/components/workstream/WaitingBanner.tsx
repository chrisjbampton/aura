import { AnswerControls } from '@/components/answer/AnswerControls'
import { NodeLink, StatusBadge } from '@/components/NodeBits'
import type { Attention } from '@/lib/workstream'

/** What is stuck until the user does something, answerable where it is listed. */
export function WaitingBanner({ items }: { items: Attention[] }) {
  if (items.length === 0) return null
  return (
    <div className="rounded-md border border-orange-300 dark:border-orange-800 bg-orange-50 dark:bg-orange-950/40 p-3 space-y-2">
      <div className="text-sm font-semibold text-orange-900 dark:text-orange-300">Waiting on you ({items.length})</div>
      {items.map(({ node, kind, reason }) => (
        <div key={node.key} className="space-y-2 border-t border-orange-200 dark:border-orange-900 pt-2 first:border-0">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <StatusBadge status={node.status} />
            <NodeLink node={node} />
            <span className="text-xs text-muted-foreground">{reason}</span>
          </div>
          <div className="max-w-2xl"><AnswerControls node={node} kind={kind} /></div>
        </div>
      ))}
    </div>
  )
}
