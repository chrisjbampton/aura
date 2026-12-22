import { cn } from '@/lib/utils'
import { statusCounts, type WorkModel } from '@/lib/workstream'

const SEGMENT_COLORS: Record<string, string> = {
  done: 'bg-green-500', merged: 'bg-green-500', inprogress: 'bg-blue-500', active: 'bg-blue-400',
  waiting: 'bg-orange-400', escalated: 'bg-orange-500', blocked: 'bg-red-500', failed: 'bg-red-800',
  pending: 'bg-slate-300 dark:bg-slate-600', proposed: 'bg-purple-300 dark:bg-purple-700',
}
const segmentColor = (status: string) => SEGMENT_COLORS[status.toLowerCase()] ?? 'bg-gray-400'

/** How far the work items have got, by status. Compact leaves out the per-status legend. */
export function ProgressBar({ model, compact }: { model: WorkModel; compact?: boolean }) {
  const { items } = model
  const counts = statusCounts(items)
  const finished = items.filter((i) => model.closed(i.node.status)).length
  if (items.length === 0) return <p className="text-xs text-muted-foreground">No work items yet.</p>
  return (
    <div className="space-y-2">
      <div className={cn('flex overflow-hidden rounded-full bg-secondary', compact ? 'h-1.5' : 'h-2.5')} role="img"
        aria-label={`${finished} of ${items.length} work items closed`}>
        {counts.map(([status, n]) => (
          <div key={status} className={segmentColor(status)} style={{ width: `${(n / items.length) * 100}%` }} title={`${status}: ${n}`} />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{finished} of {items.length} closed</span>
        {!compact && counts.map(([status, n]) => (
          <span key={status} className="flex items-center gap-1">
            <span className={cn('h-2 w-2 rounded-full', segmentColor(status))} />{status} {n}
          </span>
        ))}
      </div>
    </div>
  )
}
