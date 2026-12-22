import { AgentChip } from '@/components/AgentChip'
import { NodeLink, StatusBadge } from '@/components/NodeBits'
import { isRunning, prop } from '@/lib/agents'
import { cn } from '@/lib/utils'
import type { AgentGroup } from '@/lib/workstream'

function Group({ group, now }: { group: AgentGroup; now: number }) {
  // The running spawn speaks for the agent, otherwise the latest one.
  const current = group.entries.find((e) => isRunning(e.node)) ?? group.entries[group.entries.length - 1]
  return (
    <div className="space-y-1">
      <div className={cn('space-y-1', !group.running && 'opacity-60')}>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <AgentChip agent={current.node} now={now} />
          <span className="truncate">{current.node.title}</span>
          <StatusBadge status={current.node.status} />
        </div>
        <ul className="pl-5 space-y-0.5">
          {group.entries.map(({ node, item }) => (
            <li key={node.key} className="flex flex-wrap items-center gap-2 text-sm">
              <NodeLink node={item} />
              <StatusBadge status={item.status} />
              {prop(node, 'result') && <span className="text-xs text-muted-foreground">{prop(node, 'result')}</span>}
            </li>
          ))}
        </ul>
      </div>
      {group.helpers.length > 0 && (
        <div className="ml-2 border-l-2 border-border pl-4 space-y-2">
          {group.helpers.map((h) => <Group key={h.id} group={h} now={now} />)}
        </div>
      )}
    </div>
  )
}

/** Every agent that has worked here and on what, finished ones dimmed, helpers under their parent. */
export function AgentGroups({ groups, now }: { groups: AgentGroup[]; now: number }) {
  if (groups.length === 0) return <p className="text-sm text-muted-foreground">No agents have worked here yet.</p>
  return <div className="space-y-4">{groups.map((g) => <Group key={g.id} group={g} now={now} />)}</div>
}
