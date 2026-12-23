import { Bot, ChevronDown, ChevronRight, Lock } from 'lucide-react'
import { NodeAnchor } from '@/components/NodeAnchor'
import { StatusBadge, TypeBadge, statusRowColor } from '@/components/NodeBits'
import { ContextMarker } from '@/components/orgchart/ContextMarker'
import { AgentUsage } from '@/components/usage/AgentUsage'
import { isQuiet, isRunning, prop, QUIET_LABEL, runTime } from '@/lib/agents'
import type { OrgNode } from '@/lib/orgchart'
import { fmtDuration } from '@/lib/time'
import { cn } from '@/lib/utils'
import { isForUser, isGate, type AnswerKind } from '@/lib/attention'
import { isProposed } from '@/lib/workstream'
import { AnswerDialog } from '@/components/answer/AnswerDialog'

const BOX = 'block w-56 rounded-md border bg-card px-3 py-2 text-left text-xs shadow-sm hover:ring-2 hover:ring-ring'

/** Orange says "yours": a wait on anyone else is left uncoloured. */
const agentsWait = (node: OrgNode['node']) =>
  !isForUser(node) && ['waiting', 'escalated'].includes(node.status?.toLowerCase() ?? '')

const tint = (node: OrgNode['node']) => (agentsWait(node) ? undefined : statusRowColor(node.status, false))

function AgentBox({ entry, done, now }: { entry: OrgNode; done: boolean; now: number }) {
  const { node } = entry
  const quiet = isQuiet(node, now)
  const ran = runTime(node, now)
  return (
    <NodeAnchor nodeKey={node.key} title={node.title}
      className={cn(BOX, 'rounded-2xl', tint(node), isRunning(node) && 'agent-running',
        quiet && 'border-2 border-amber-500 bg-amber-100 dark:bg-amber-950/60', done && 'opacity-60')}>
      <div className="flex items-center gap-1 font-medium">
        <Bot size={13} className="shrink-0" />
        <span className="truncate">{prop(node, 'role') ?? node.title}</span>
        <ContextMarker node={node} />
      </div>
      {prop(node, 'role') && <div className="truncate">{node.title}</div>}
      <div className="truncate text-muted-foreground">
        {[prop(node, 'model'), ran === undefined ? undefined : fmtDuration(ran), node.status].filter(Boolean).join(' · ')}
      </div>
      <AgentUsage agentKey={node.key} />
      {quiet && <div className="font-medium text-amber-800 dark:text-amber-300">{QUIET_LABEL}</div>}
    </NodeAnchor>
  )
}

function WorkBox({ entry, dimmed }: { entry: OrgNode; dimmed?: boolean }) {
  const { node } = entry
  const gate = isGate(node)
  return (
    <NodeAnchor nodeKey={node.key} title={node.title}
      className={cn(BOX, tint(node), dimmed && 'opacity-60',
        gate && (isForUser(node) ? 'border-2 border-orange-500' : 'border-2 border-muted-foreground/40'), isProposed(node) && 'border-2 border-dashed border-purple-400')}>
      <div className="flex items-center gap-1">
        <TypeBadge type={node.type} />
        {gate && (
          <span className={cn('flex items-center gap-0.5',
            isForUser(node) ? 'font-semibold text-orange-700 dark:text-orange-300' : 'text-muted-foreground')}>
            <Lock size={11} />gate
          </span>
        )}
        <ContextMarker node={node} />
        <span className="ml-auto"><StatusBadge status={node.status} muted={agentsWait(node)} /></span>
      </div>
      <div className="mt-1 line-clamp-2 font-medium">{node.title}</div>
      <div className="font-mono text-muted-foreground">{node.key}</div>
    </NodeAnchor>
  )
}

/** One box of the chart, with the control that folds its branch away. */
export function OrgBox({ entry, count, done, dimmed, collapsed, onToggle, now, asked }: {
  entry: OrgNode
  /** How many panels hang under this box: its artifacts and its children. */
  count: number
  /** Set when this item is waiting on the person. */
  asked?: AnswerKind
  done: boolean
  /** Set when this item is closed and shown only for what is under it. */
  dimmed?: boolean
  collapsed: boolean
  onToggle: () => void
  now: number
}) {
  return (
    <div className="flex items-start gap-1">
      {entry.isAgent ? <AgentBox entry={entry} done={done} now={now} /> : (
        <div>
          <WorkBox entry={entry} dimmed={dimmed} />
          {asked && <div className="mt-1 flex justify-end"><AnswerDialog node={entry.node} kind={asked} /></div>}
        </div>
      )}
      {count > 0 && (
        <button type="button" onClick={onToggle} aria-expanded={!collapsed}
          aria-label={`${collapsed ? 'Expand' : 'Collapse'} ${entry.node.key}`}
          className="mt-4 flex items-center rounded border border-border bg-card px-1 text-xs text-muted-foreground hover:bg-accent">
          {collapsed ? <><ChevronRight size={12} />{count}</> : <ChevronDown size={12} />}
        </button>
      )}
    </div>
  )
}
