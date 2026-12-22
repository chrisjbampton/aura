import { Link } from 'react-router-dom'
import { NodeLink, StatusBadge } from '@/components/NodeBits'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { prop } from '@/lib/agents'
import { nodeHref } from '@/lib/utils'
import { blockedItems, readyNext, type WorkModel } from '@/lib/workstream'

/** What can start next, and what cannot yet and why. */
export function Upcoming({ model }: { model: WorkModel }) {
  const ready = readyNext(model)
  const blocked = blockedItems(model)
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-sm">Upcoming</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1">
          <div className="text-xs font-medium text-muted-foreground">Ready next ({ready.length})</div>
          {ready.length === 0 && <p className="text-sm text-muted-foreground">Nothing.</p>}
          {ready.map(({ node }) => <div key={node.key} className="truncate text-sm"><NodeLink node={node} /></div>)}
        </div>
        <div className="space-y-2">
          <div className="text-xs font-medium text-muted-foreground">Blocked ({blocked.length})</div>
          {blocked.length === 0 && <p className="text-sm text-muted-foreground">Nothing.</p>}
          {blocked.map(({ node, blockers }) => (
            <div key={node.key} className="text-sm">
              <div className="truncate"><NodeLink node={node} /></div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 pl-3 text-xs text-muted-foreground">
                {blockers.length > 0 ? 'blocked by' : prop(node, 'blockedReason') ?? 'marked Blocked'}
                {blockers.map((b) => (
                  <span key={b.key} className="flex items-center gap-1">
                    <Link to={nodeHref(b.key)} title={b.title} className="font-mono hover:underline">{b.key}</Link>
                    <StatusBadge status={b.status} />
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
