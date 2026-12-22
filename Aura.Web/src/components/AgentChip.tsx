import { Link } from 'react-router-dom'
import { Bot } from 'lucide-react'
import { isRunning, prop, runTime } from '@/lib/agents'
import { fmtDuration } from '@/lib/time'
import { cn, nodeHref } from '@/lib/utils'
import type { TreeNode } from '@/types/nodes'

/** One agent at a glance: role, model and how long it has run. */
export function AgentChip({ agent, now }: { agent: TreeNode; now: number }) {
  const ran = runTime(agent, now)
  return (
    <Link
      to={nodeHref(agent.key)}
      title={`${agent.key}: ${agent.title}`}
      className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs whitespace-nowrap hover:bg-accent',
        isRunning(agent)
          ? 'border-blue-300 dark:border-blue-800 text-blue-800 dark:text-blue-300'
          : 'border-border text-muted-foreground')}
    >
      <Bot size={12} />
      {prop(agent, 'role') ?? agent.title}
      {prop(agent, 'model') && <span className="text-muted-foreground">· {prop(agent, 'model')}</span>}
      {ran !== undefined && <span className="text-muted-foreground">· {fmtDuration(ran)}</span>}
    </Link>
  )
}
