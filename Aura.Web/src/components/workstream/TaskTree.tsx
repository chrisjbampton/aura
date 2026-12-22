import { AgentChip } from '@/components/AgentChip'
import { NodeLink, StatusBadge, TypeBadge } from '@/components/NodeBits'
import { cn } from '@/lib/utils'
import { runningAgentsOn, type WorkModel } from '@/lib/workstream'

/** Epics, stories and tasks in their manual order, with who is on each right now. */
export function TaskTree({ model, now }: { model: WorkModel; now: number }) {
  const onStream = runningAgentsOn(model, model.root.key)
  return (
    <div>
      {onStream.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pb-2 border-b border-border text-xs text-muted-foreground">
          On the {model.root.type} itself
          {onStream.map((a) => <AgentChip key={a.node.key} agent={a.node} now={now} />)}
        </div>
      )}
      {model.items.length === 0 && <p className="text-sm text-muted-foreground">No tasks yet.</p>}
      {model.items.map(({ node, depth }) => (
        <div key={node.key} className={cn('py-1.5 border-b border-border last:border-0', model.holders?.has(node.key) && 'opacity-60')} style={{ paddingLeft: depth * 20 }}>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <TypeBadge type={node.type} />
            <div className="flex-1 min-w-48 truncate"><NodeLink node={node} /></div>
            {runningAgentsOn(model, node.key).map((a) => <AgentChip key={a.node.key} agent={a.node} now={now} />)}
            <StatusBadge status={node.status} />
          </div>
          {!model.closed(node.status) && node.lastEvent && node.lastEvent.kind !== 'status' && (
            <div className="truncate text-xs text-muted-foreground" title={node.lastEvent.text}>
              {node.lastEvent.author ?? 'system'}: {node.lastEvent.text}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
