import { Link } from 'react-router-dom'
import { StatusBadge, TypeBadge } from '@/components/NodeBits'
import { cn, nodeHref } from '@/lib/utils'
import { statusCounts, type WorkModel } from '@/lib/workstream'

const SEGMENT_COLORS: Record<string, string> = {
  done: 'bg-green-500', merged: 'bg-green-500', inprogress: 'bg-blue-500', active: 'bg-blue-400',
  waiting: 'bg-orange-400', escalated: 'bg-orange-500', blocked: 'bg-red-500', failed: 'bg-red-800',
  pending: 'bg-slate-300 dark:bg-slate-600', proposed: 'bg-purple-300 dark:bg-purple-700',
}
const segmentColor = (status: string) => SEGMENT_COLORS[status.toLowerCase()] ?? 'bg-gray-400'

/** Title, status and how far the work items under it have got. */
export function WorkHeader({ model }: { model: WorkModel }) {
  const { root, items } = model
  const counts = statusCounts(items)
  const finished = items.filter((i) => model.closed(i.node.status)).length
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-semibold">{root.title}</h1>
        <StatusBadge status={root.status} />
        <TypeBadge type={root.type} />
        <Link to={nodeHref(root.key)} className="font-mono text-xs text-muted-foreground hover:underline">{root.key}</Link>
      </div>
      {items.length > 0 && (
        <>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-secondary" role="img"
            aria-label={`${finished} of ${items.length} work items closed`}>
            {counts.map(([status, n]) => (
              <div key={status} className={segmentColor(status)} style={{ width: `${(n / items.length) * 100}%` }} title={`${status}: ${n}`} />
            ))}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">{finished} of {items.length} closed</span>
            {counts.map(([status, n]) => (
              <span key={status} className="flex items-center gap-1">
                <span className={cn('h-2 w-2 rounded-full', segmentColor(status))} />{status} {n}
              </span>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
