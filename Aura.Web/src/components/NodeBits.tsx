import { NodeAnchor } from '@/components/NodeAnchor'
import { cn, fmtDate } from '@/lib/utils'
import type { NodeSummary } from '@/types/nodes'

// Status is free text, so colour by well-known names and fall back to neutral.
const STATUS_COLORS: Record<string, string> = {
  active: 'bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-300',
  inprogress: 'bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-300',
  open: 'bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-300',
  pending: 'bg-slate-100 dark:bg-slate-900/50 text-slate-700 dark:text-slate-300',
  waiting: 'bg-orange-100 dark:bg-orange-900/50 text-orange-800 dark:text-orange-300',
  blocked: 'bg-red-100 dark:bg-red-900/50 text-red-800 dark:text-red-300',
  escalated: 'bg-orange-100 dark:bg-orange-900/50 text-orange-800 dark:text-orange-300',
  inreview: 'bg-indigo-600 text-white',
  parked: 'bg-gray-100 dark:bg-gray-900/50 text-gray-600 dark:text-gray-400',
  proposed: 'bg-purple-100 dark:bg-purple-900/50 text-purple-800 dark:text-purple-300',
  done: 'bg-green-100 dark:bg-green-900/50 text-green-800 dark:text-green-300',
  merged: 'bg-green-100 dark:bg-green-900/50 text-green-800 dark:text-green-300',
  failed: 'bg-red-100 dark:bg-red-900/50 text-red-800 dark:text-red-300',
}

// Row tints for the Hierarchy "Status" highlight: [child row, root row]. Same hues as STATUS_COLORS.
const STATUS_ROW_COLORS: Record<string, [string, string]> = {
  active: ['bg-blue-50 dark:bg-blue-950/40', 'bg-blue-100 dark:bg-blue-900/50'],
  inprogress: ['bg-blue-50 dark:bg-blue-950/40', 'bg-blue-100 dark:bg-blue-900/50'],
  open: ['bg-blue-50 dark:bg-blue-950/40', 'bg-blue-100 dark:bg-blue-900/50'],
  inreview: ['bg-indigo-100 dark:bg-indigo-900/50', 'bg-indigo-200 dark:bg-indigo-900/70'],
  pending: ['bg-slate-50 dark:bg-slate-950/40', 'bg-slate-100 dark:bg-slate-900/50'],
  waiting: ['bg-orange-50 dark:bg-orange-950/40', 'bg-orange-100 dark:bg-orange-900/50'],
  escalated: ['bg-orange-50 dark:bg-orange-950/40', 'bg-orange-100 dark:bg-orange-900/50'],
  blocked: ['bg-red-50 dark:bg-red-950/40', 'bg-red-100 dark:bg-red-900/50'],
  failed: ['bg-red-50 dark:bg-red-950/40', 'bg-red-100 dark:bg-red-900/50'],
  parked: ['bg-gray-50 dark:bg-gray-950/40', 'bg-gray-200 dark:bg-gray-900/70'],
  proposed: ['bg-purple-50 dark:bg-purple-950/40', 'bg-purple-100 dark:bg-purple-900/50'],
  done: ['bg-green-50 dark:bg-green-950/40', 'bg-green-100 dark:bg-green-900/50'],
  merged: ['bg-green-50 dark:bg-green-950/40', 'bg-green-100 dark:bg-green-900/50'],
}

/** Tint class for a row in the given status, or undefined when the status has no colour. */
export function statusRowColor(status: string | undefined, root: boolean): string | undefined {
  return STATUS_ROW_COLORS[(status ?? '').toLowerCase().replace(/[^a-z]/g, '')]?.[root ? 1 : 0]
}

export function StatusBadge({ status, muted }: {
  status?: string
  /** Says the status without the colour that would draw the eye to it. */
  muted?: boolean
}) {
  if (!status) return <span className="text-xs text-muted-foreground">—</span>
  const color = (muted ? undefined : STATUS_COLORS[status.toLowerCase().replace(/[^a-z]/g, '')]) ?? 'bg-secondary text-secondary-foreground'
  return <span className={cn('inline-block rounded px-2 py-0.5 text-xs font-medium whitespace-nowrap', color)}>{status}</span>
}

// Distinct hues per type; kept away from the status palette (blue/green/red/orange) where possible.
const TYPE_COLORS: Record<string, string> = {
  project: 'bg-teal-200 dark:bg-teal-800/60 text-teal-900 dark:text-teal-200 border-teal-300 dark:border-teal-700',
  workstream: 'bg-violet-100 dark:bg-violet-900/50 text-violet-800 dark:text-violet-300 border-violet-200 dark:border-violet-800',
  agenticworkstream: 'bg-violet-100 dark:bg-violet-900/50 text-violet-800 dark:text-violet-300 border-violet-200 dark:border-violet-800',
  epic: 'bg-purple-100 dark:bg-purple-900/50 text-purple-800 dark:text-purple-300 border-purple-200 dark:border-purple-800',
  story: 'bg-sky-100 dark:bg-sky-900/50 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-800',
  task: 'bg-cyan-100 dark:bg-cyan-900/50 text-cyan-800 dark:text-cyan-300 border-cyan-200 dark:border-cyan-800',
  defect: 'bg-rose-100 dark:bg-rose-900/50 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800',
  bugfix: 'bg-pink-100 dark:bg-pink-900/50 text-pink-800 dark:text-pink-300 border-pink-200 dark:border-pink-800',
  investigation: 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  escalation: 'bg-fuchsia-100 dark:bg-fuchsia-900/50 text-fuchsia-800 dark:text-fuchsia-300 border-fuchsia-200 dark:border-fuchsia-800',
  art: 'bg-orange-100 dark:bg-orange-900/50 text-orange-800 dark:text-orange-300 border-orange-200 dark:border-orange-800',
  pr: 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  slack: 'bg-lime-100 dark:bg-lime-900/50 text-lime-800 dark:text-lime-300 border-lime-200 dark:border-lime-800',
  email: 'bg-indigo-100 dark:bg-indigo-900/50 text-indigo-800 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
  meeting: 'bg-teal-100 dark:bg-teal-900/50 text-teal-800 dark:text-teal-300 border-teal-200 dark:border-teal-800',
  doc: 'bg-pink-300 dark:bg-pink-700 text-pink-950 dark:text-pink-50 border-pink-400 dark:border-pink-600',
  datadog: 'bg-yellow-100 dark:bg-yellow-900/50 text-yellow-800 dark:text-yellow-300 border-yellow-200 dark:border-yellow-800',
  link: 'bg-slate-100 dark:bg-slate-900/50 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800',
}

// Row tints for the Hierarchy "Type" highlight: [child row, root row]. Same hues as TYPE_COLORS.
const TYPE_ROW_COLORS: Record<string, [string, string]> = {
  workstream: ['bg-violet-50 dark:bg-violet-950/40', 'bg-violet-100 dark:bg-violet-900/50'],
  agenticworkstream: ['bg-violet-50 dark:bg-violet-950/40', 'bg-violet-100 dark:bg-violet-900/50'],
  epic: ['bg-purple-50 dark:bg-purple-950/40', 'bg-purple-100 dark:bg-purple-900/50'],
  story: ['bg-sky-50 dark:bg-sky-950/40', 'bg-sky-100 dark:bg-sky-900/50'],
  task: ['bg-cyan-50 dark:bg-cyan-950/40', 'bg-cyan-100 dark:bg-cyan-900/50'],
  defect: ['bg-rose-50 dark:bg-rose-950/40', 'bg-rose-100 dark:bg-rose-900/50'],
  bugfix: ['bg-pink-50 dark:bg-pink-950/40', 'bg-pink-100 dark:bg-pink-900/50'],
  investigation: ['bg-amber-50 dark:bg-amber-950/40', 'bg-amber-100 dark:bg-amber-900/50'],
  escalation: ['bg-fuchsia-50 dark:bg-fuchsia-950/40', 'bg-fuchsia-100 dark:bg-fuchsia-900/50'],
  art: ['bg-orange-50 dark:bg-orange-950/40', 'bg-orange-100 dark:bg-orange-900/50'],
  pr: ['bg-emerald-50 dark:bg-emerald-950/40', 'bg-emerald-100 dark:bg-emerald-900/50'],
  slack: ['bg-lime-50 dark:bg-lime-950/40', 'bg-lime-100 dark:bg-lime-900/50'],
  email: ['bg-indigo-50 dark:bg-indigo-950/40', 'bg-indigo-100 dark:bg-indigo-900/50'],
  meeting: ['bg-teal-50 dark:bg-teal-950/40', 'bg-teal-100 dark:bg-teal-900/50'],
  doc: ['bg-stone-50 dark:bg-stone-950/40', 'bg-stone-100 dark:bg-stone-900/50'],
  datadog: ['bg-yellow-50 dark:bg-yellow-950/40', 'bg-yellow-100 dark:bg-yellow-900/50'],
  link: ['bg-slate-50 dark:bg-slate-950/40', 'bg-slate-100 dark:bg-slate-900/50'],
}

/** Tint class for a row of the given type, or undefined when the type has no colour. */
export function typeRowColor(type: string, root: boolean): string | undefined {
  return TYPE_ROW_COLORS[type.toLowerCase().replace(/[^a-z]/g, '')]?.[root ? 1 : 0]
}

export function TypeBadge({ type }: { type: string }) {
  const color = TYPE_COLORS[type.toLowerCase().replace(/[^a-z]/g, '')] ?? 'border-border text-muted-foreground'
  return <span className={cn('inline-block rounded border px-1.5 py-0.5 text-xs font-medium', color)}>{type}</span>
}

export function NodeLink({ node }: { node: Pick<NodeSummary, 'key' | 'title'> }) {
  return (
    <NodeAnchor nodeKey={node.key} className="hover:underline">
      <span className="font-mono text-xs text-muted-foreground mr-2">{node.key}</span>
      {node.title}
    </NodeAnchor>
  )
}

export function NodeRow({ node }: { node: NodeSummary }) {
  return (
    <div className="flex items-center gap-3 py-2 border-b border-border last:border-0 text-sm">
      <TypeBadge type={node.type} />
      <div className="flex-1 min-w-0 truncate"><NodeLink node={node} /></div>
      <StatusBadge status={node.status} />
      <span className="text-xs text-muted-foreground w-24 text-right">{fmtDate(node.updatedAt)}</span>
    </div>
  )
}

export function Warnings({ items }: { items?: string[] }) {
  if (!items?.length) return null
  return (
    <div className="rounded-md border border-yellow-300 dark:border-yellow-800 bg-yellow-50 dark:bg-yellow-950/40 text-yellow-900 text-xs p-2 space-y-1">
      {items.map((w, i) => <div key={i}>{w}</div>)}
    </div>
  )
}
