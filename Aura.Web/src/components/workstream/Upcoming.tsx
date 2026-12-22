import { NodeLink, StatusBadge } from '@/components/NodeBits'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { prop } from '@/lib/agents'
import { NodeAnchor } from '@/components/NodeAnchor'
import { blockedItems, proposedItems, readyNext, type WorkModel } from '@/lib/workstream'

/** What can start next, what cannot yet and why, and what has only been suggested. */
export function Upcoming({ model, withProposed = true }: {
  model: WorkModel
  /** False where the proposals have a section of their own. */
  withProposed?: boolean
}) {
  const ready = readyNext(model)
  const blocked = blockedItems(model)
  const proposed = withProposed ? proposedItems(model) : []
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
                    <NodeAnchor nodeKey={b.key} title={b.title} className="font-mono hover:underline">{b.key}</NodeAnchor>
                    <StatusBadge status={b.status} />
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
        {proposed.length > 0 && (
          <div className="space-y-2">
            <div className="text-xs font-medium text-muted-foreground">Proposed ({proposed.length})</div>
            {proposed.map(({ node, parent, proposedBy }) => (
              <div key={node.key} className="text-sm">
                <div className="truncate"><NodeLink node={node} /></div>
                <div className="truncate pl-3 text-xs text-muted-foreground">
                  {parent && <>under <NodeAnchor nodeKey={parent.key} title={parent.title} className="font-mono hover:underline">{parent.key}</NodeAnchor></>}
                  {proposedBy && ` · proposed by ${proposedBy}`}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
