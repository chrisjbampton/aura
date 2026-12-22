import { Bot } from 'lucide-react'
import { isQuiet, isRunning, prop, QUIET_LABEL, runTime } from '@/lib/agents'
import { fmtDuration } from '@/lib/time'
import { cn } from '@/lib/utils'
import { NodeAnchor } from '@/components/NodeAnchor'
import type { TreeNode } from '@/types/nodes'

/** One agent at a glance: role, model and how long it has run. */
export function AgentChip({ agent, now }: { agent: TreeNode; now: number }) {
  const ran = runTime(agent, now)
  const quiet = isQuiet(agent, now)
  return (
    <NodeAnchor
      nodeKey={agent.key}
      title={`${agent.key}: ${agent.title}${quiet ? ` (${QUIET_LABEL.toLowerCase()})` : ''}`}
      className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs whitespace-nowrap hover:bg-accent',
        quiet
          ? 'border-amber-400 dark:border-amber-600 bg-amber-100 dark:bg-amber-950/50 text-amber-900 dark:text-amber-300'
          : isRunning(agent)
          ? 'border-blue-300 dark:border-blue-800 text-blue-800 dark:text-blue-300'
          : 'border-border text-muted-foreground')}
    >
      <Bot size={12} />
      {prop(agent, 'role') ?? agent.title}
      {prop(agent, 'model') && <span className="text-muted-foreground">· {prop(agent, 'model')}</span>}
      {ran !== undefined && <span className="text-muted-foreground">· {fmtDuration(ran)}</span>}
      {quiet && <span className="font-medium">· quiet</span>}
    </NodeAnchor>
  )
}
