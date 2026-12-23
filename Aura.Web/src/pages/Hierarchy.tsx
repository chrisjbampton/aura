import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ban, ChevronDown, ChevronRight, CornerDownRight, ExternalLink, Link2, Network, type LucideIcon } from 'lucide-react'
import { listEdges, listNodes, listVocab, moveNode } from '../api/nodes'
import type { NodeSummary } from '../types/nodes'
import { StatusBadge, TypeBadge, statusRowColor, typeRowColor } from '@/components/NodeBits'
import { EditEdgeDialog, type EdgeRef } from '@/components/EditEdgeDialog'
import { useNodeContextMenu } from '@/components/NodeContextMenu'
import { NodeAnchor } from '@/components/NodeAnchor'
import { since, useStoredFlag } from '@/lib/recency'
import { cn } from '@/lib/utils'

type Linked = { node: NodeSummary; types: string[] }
// children = real 'parent' children (draggable); linked = nodes this one points at via any other relation, shown as leaves.
type Tree = { node: NodeSummary; children: Tree[]; linked: Linked[] }
type Zone = 'before' | 'into'

const COLLAPSED_KEY = 'aura.hierarchy.collapsed'
const HIGHLIGHT_KEY = 'aura.hierarchy.highlight'
const CLOSED_DAY_KEY = 'aura.hierarchy.closed1d'
const RECENT_KEY = 'aura.hierarchy.recent1d'
const RECENT_CLOSED_MS = 30 * 24 * 60 * 60 * 1000

type Highlight = 'default' | 'status' | 'type'
const HIGHLIGHTS: { value: Highlight; label: string }[] = [
  { value: 'default', label: 'Default' },
  { value: 'status', label: 'Status' },
  { value: 'type', label: 'Type' },
]

const REL_ICONS: Record<string, LucideIcon> = {
  parent: CornerDownRight,
  'blocked-by': Ban,
  related: Link2,
  links: ExternalLink,
}

function RelIcon({ type, onClick }: { type: string; onClick: () => void }) {
  const Icon = REL_ICONS[type] ?? Network
  return (
    <button type="button" title={`${type} — click to edit`} onClick={onClick} className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground">
      <Icon size={14} />
    </button>
  )
}

function loadHighlight(): Highlight {
  try { const v = localStorage.getItem(HIGHLIGHT_KEY); return v === 'status' || v === 'type' ? v : 'default' } catch { return 'default' }
}

function loadCollapsed(): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? '[]')) } catch { return new Set() }
}

function isDescendant(t: Tree, key: string): boolean {
  return t.children.some((c) => c.node.key === key || isDescendant(c, key))
}

export function Hierarchy() {
  const qc = useQueryClient()
  const ctx = useNodeContextMenu()
  const [showClosed, setShowClosed] = useState(false)
  const [showRecentClosed, setShowRecentClosed] = useState(false)
  const [closedDay, setClosedDay] = useStoredFlag(CLOSED_DAY_KEY)
  const [recentOnly, setRecentOnly] = useStoredFlag(RECENT_KEY)
  const [highlight, setHighlight] = useState<Highlight>(loadHighlight)
  const [savedCollapsed, setSavedCollapsed] = useState<Set<string>>(loadCollapsed)
  // The narrowed tree starts fully open, so that nothing recent is hidden in a branch folded away earlier.
  const [recentCollapsed, setRecentCollapsed] = useState<Set<string>>(new Set())
  const collapsed = recentOnly ? recentCollapsed : savedCollapsed
  const [editEdge, setEditEdge] = useState<EdgeRef | null>(null)
  const [dragKey, setDragKey] = useState<string | null>(null)
  const [over, setOver] = useState<{ key: string; zone: Zone } | null>(null)

  // Recent items are shown whether closed or not when both 1d options are on.
  const allClosed = showClosed || showRecentClosed || (closedDay && recentOnly)
  const { data: list, isLoading, error } = useQuery({
    queryKey: ['hierarchy', allClosed, closedDay, recentOnly],
    queryFn: () => listNodes({
      includeClosed: allClosed, includeSnoozed: true, limit: 1000,
      closedSince: closedDay && !allClosed ? since() : undefined,
      updatedSince: recentOnly ? since() : undefined,
      // Open work under a closed parent is shown in place, under that parent, rather than at the top level.
      keepAncestors: true,
    }),
    refetchInterval: 60_000,
  })
  const { data: vocab } = useQuery({ queryKey: ['vocab'], queryFn: listVocab, staleTime: 5 * 60_000 })
  const closedStatuses = useMemo(
    () => new Set((vocab?.statuses ?? []).filter((s) => s.closed).map((s) => s.value.toLowerCase())), [vocab])
  const isClosed = (status?: string) => closedStatuses.has((status ?? '').toLowerCase())
  const { data: edges } = useQuery({ queryKey: ['edges'], queryFn: listEdges, refetchInterval: 60_000 })

  const { roots, byKey } = useMemo(() => {
    // "Show closed (30d)" keeps open nodes plus closed ones touched in the last 30 days; "Show closed" keeps everything.
    const cutoff = Date.now() - RECENT_CLOSED_MS
    const visible = (list?.nodes ?? []).filter((n) =>
      showClosed || !showRecentClosed || n.ancestorOnly || !closedStatuses.has((n.status ?? '').toLowerCase()) || new Date(n.updatedAt).getTime() >= cutoff)
    const rank = new Map((edges ?? []).filter((e) => e.type === 'parent').map((e) => [e.from, e.rank]))
    const nodes = new Map(visible.map((n) => [n.key, { node: n, children: [] as Tree[], linked: [] as Linked[] }]))
    const roots: Tree[] = []
    for (const t of nodes.values()) {
      // Ancestors are always listed, so this only happens past the list limit: the node is shown at the top level
      // rather than vanishing.
      const parent = t.node.parent ? nodes.get(t.node.parent) : undefined
      if (parent) parent.children.push(t); else roots.push(t)
    }
    for (const t of nodes.values()) t.children.sort((a, b) => (rank.get(a.node.key) ?? 0) - (rank.get(b.node.key) ?? 0))
    // Any other relation ('X links Y', 'X related Y', ...) lists its target under its source, deduped per node.
    // 'blocked-by' is skipped: a blocker shows under its own parent, not under the node it blocks.
    for (const e of edges ?? []) {
      if (e.type === 'parent' || e.type === 'blocked-by') continue
      const owner = nodes.get(e.from), linked = nodes.get(e.to)
      if (!owner || !linked || owner === linked || owner.children.includes(linked)) continue
      const existing = owner.linked.find((l) => l.node === linked.node)
      if (!existing) owner.linked.push({ node: linked.node, types: [e.type] })
      else if (!existing.types.includes(e.type)) existing.types.push(e.type)
    }
    // A parentless node that something links to is shown under that node, not also at the top level —
    // unless that would leave it unreachable (e.g. a link cycle), in which case it stays a root.
    const linkedTo = new Set<string>()
    for (const t of nodes.values()) for (const l of t.linked) linkedTo.add(l.node.key)
    const top = roots.filter((t) => !linkedTo.has(t.node.key))
    const seen = new Set<string>()
    const visit = (t: Tree) => {
      if (seen.has(t.node.key)) return
      seen.add(t.node.key)
      t.children.forEach(visit)
      t.linked.forEach((l) => visit(nodes.get(l.node.key)!))
    }
    top.forEach(visit)
    for (const t of roots) if (!seen.has(t.node.key)) { top.push(t); visit(t) }
    return { roots: top, byKey: nodes }
  }, [list, edges, closedStatuses, showClosed, showRecentClosed])

  const move = useMutation({
    mutationFn: (v: { key: string; parentKey: string | null; beforeKey: string | null }) => moveNode(v.key, v.parentKey, v.beforeKey),
    onSettled: () => qc.invalidateQueries(),
  })

  const chooseHighlight = (h: Highlight) => {
    setHighlight(h)
    try { localStorage.setItem(HIGHLIGHT_KEY, h) } catch { /* storage unavailable */ }
  }

  const toggle = (key: string) => {
    const next = new Set(collapsed)
    if (!next.delete(key)) next.add(key)
    if (recentOnly) { setRecentCollapsed(next); return }
    setSavedCollapsed(next)
    try { localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...next])) } catch { /* storage unavailable */ }
  }

  const drop = (target: Tree, zone: Zone) => {
    const dragged = dragKey ? byKey.get(dragKey) : undefined
    setDragKey(null); setOver(null)
    if (!dragged || dragged === target || isDescendant(dragged, target.node.key)) return
    if (zone === 'into') move.mutate({ key: dragged.node.key, parentKey: target.node.key, beforeKey: null })
    else move.mutate({ key: dragged.node.key, parentKey: target.node.parent ?? null, beforeKey: target.node.key })
  }

  /** How a row stands out: an ancestor that is only there to place what is under it, and the 1d options. */
  const recencyStyle = (n: NodeSummary) => cn(
    closedDay && !showClosed && !showRecentClosed && isClosed(n.status) && 'opacity-50',
    n.ancestorOnly && 'text-muted-foreground italic',
    recentOnly && !n.ancestorOnly && 'shadow-[inset_3px_0_0_0_#0ea5e9]',
  )

  // Rows render depth-first in visual order, so a running counter gives each visible row its stripe.
  let rowIndex = 0

  const renderLinked = (l: Linked, depth: number, ownerKey: string): React.ReactNode => {
    const striped = rowIndex++ % 2 === 1
    return (
      <div
        key={`link:${l.node.key}`}
        onContextMenu={ctx.onContextMenu(l.node)}
        className={cn('flex items-center gap-2 py-1.5 pr-2 text-sm border-b border-border', striped && 'bg-muted/50', recencyStyle(l.node))}
        style={{ paddingLeft: 8 + depth * 20 }}
      >
        <span className="w-4" />
        <span className="flex gap-0.5">{l.types.map((t) => <RelIcon key={t} type={t} onClick={() => setEditEdge({ from: ownerKey, type: t, to: l.node.key })} />)}</span>
        <TypeBadge type={l.node.type} />
        <NodeAnchor nodeKey={l.node.key} className={cn('flex-1 min-w-0 truncate hover:underline', l.node.snoozed && 'opacity-60')}>
          <span className="font-mono text-xs text-muted-foreground mr-2">{l.node.key}</span>{l.node.title}
        </NodeAnchor>
        <StatusBadge status={l.node.status} />
      </div>
    )
  }

  const renderRow = (t: Tree, depth: number, rel?: string, parentKey?: string): React.ReactNode => {
    const striped = rowIndex++ % 2 === 1
    // Status/Type highlight falls back to the default striping for statuses without a colour.
    const statusTint = highlight === 'status' ? statusRowColor(t.node.status, depth === 0)
      : highlight === 'type' ? typeRowColor(t.node.type, depth === 0) : undefined
    const open = !collapsed.has(t.node.key)
    const childCount = t.children.length + t.linked.length
    const zone = over?.key === t.node.key ? over.zone : null
    return (
      <div key={t.node.key}>
        <div
          draggable
          onContextMenu={ctx.onContextMenu(t.node)}
          onDragStart={() => setDragKey(t.node.key)}
          onDragEnd={() => { setDragKey(null); setOver(null) }}
          onDragOver={(e) => {
            if (!dragKey) return
            e.preventDefault()
            const r = e.currentTarget.getBoundingClientRect()
            setOver({ key: t.node.key, zone: e.clientY - r.top < r.height / 3 ? 'before' : 'into' })
          }}
          onDrop={(e) => { e.preventDefault(); if (over) drop(t, over.zone) }}
          className={cn(
            'flex items-center gap-2 py-1.5 pr-2 text-sm border-b border-border cursor-grab',
            !statusTint && striped && 'bg-muted/50',
            !statusTint && depth === 0 && 'bg-muted-foreground/25',
            // Top-level rows are taller, with their titles in small caps, so the roots stand out as headings.
            depth === 0 && 'min-h-[3.125rem]',
            statusTint,
            zone === 'into' && 'bg-accent', zone === 'before' && 'border-t-2 border-t-primary',
            recencyStyle(t.node),
            dragKey === t.node.key && 'opacity-40',
          )}
          style={{ paddingLeft: 8 + depth * 20 }}
        >
          <button className="w-4 text-muted-foreground" onClick={() => toggle(t.node.key)} disabled={childCount === 0}>
            {childCount > 0 && (open ? <ChevronDown size={14} /> : <ChevronRight size={14} />)}
          </button>
          {rel && parentKey && <RelIcon type={rel} onClick={() => setEditEdge({ from: t.node.key, type: rel, to: parentKey })} />}
          <TypeBadge type={t.node.type} />
          <NodeAnchor nodeKey={t.node.key} className={cn('flex flex-1 min-w-0 items-center hover:underline', t.node.snoozed && 'opacity-60')}>
            {/* Each centred on the row rather than sharing a baseline, as a root's title is larger than its key. */}
            {/* Small capitals sit low in their line, so a root's key is nudged down to meet them. */}
            <span className={cn('shrink-0 font-mono text-xs text-muted-foreground mr-2', depth === 0 && 'relative top-0.5')}>{t.node.key}</span>
            <span className={cn('truncate', depth === 0 && 'text-lg [font-variant-caps:small-caps]')}>{t.node.title}</span>
          </NodeAnchor>
          {childCount > 0 && !open && <span className="text-xs text-muted-foreground">{childCount}</span>}
          <StatusBadge status={t.node.status} />
        </div>
        {open && t.children.map((c) => renderRow(c, depth + 1, 'parent', t.node.key))}
        {open && t.linked.map((l) => renderLinked(l, depth + 1, t.node.key))}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Hierarchy</h1>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-md border border-border px-3 py-2 text-sm">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">View options</span>
        <label className="flex items-center gap-1"><input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} />Show closed</label>
        <label className="flex items-center gap-1"><input type="checkbox" checked={showRecentClosed} disabled={showClosed} onChange={(e) => setShowRecentClosed(e.target.checked)} />Show closed (30d)</label>
        <label className="flex items-center gap-1"><input type="checkbox" checked={closedDay} disabled={showClosed || showRecentClosed} onChange={(e) => setClosedDay(e.target.checked)} />Show closed (1d)</label>
        <label className="flex items-center gap-1"><input type="checkbox" checked={recentOnly} onChange={(e) => setRecentOnly(e.target.checked)} />Recently updated (1d)</label>
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">Highlight</span>
          <div className="inline-flex overflow-hidden rounded-md border border-input">
            {HIGHLIGHTS.map((h) => (
              <button
                key={h.value}
                type="button"
                aria-pressed={highlight === h.value}
                onClick={() => chooseHighlight(h.value)}
                className={cn('px-3 py-1 text-sm border-r border-input last:border-r-0 hover:bg-accent', highlight === h.value && 'bg-primary text-primary-foreground hover:bg-primary')}
              >
                {h.label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">Drag onto a node to make it a child; drop on a node's top edge to place it just before. Top-level nodes are ordered by priority, not manually.</p>
      {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {error && <p className="text-sm text-destructive">{(error as Error).message}</p>}
      {ctx.error && <p className="text-sm text-destructive">{ctx.error.message}</p>}
      {ctx.menu}
      <EditEdgeDialog edge={editEdge} onClose={() => setEditEdge(null)} />
      {move.error && <p className="text-sm text-destructive">{(move.error as Error).message}</p>}
      <div
        className="rounded-md border border-border"
        onDragOver={(e) => { if (dragKey) e.preventDefault() }}
      >
        {roots.map((t) => renderRow(t, 0))}
        {list && roots.length === 0 && <p className="p-4 text-sm text-muted-foreground">{recentOnly ? 'Nothing was updated in the last 24 hours.' : 'No nodes.'}</p>}
      </div>
      {dragKey && (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={() => { const k = dragKey; setDragKey(null); setOver(null); if (k) move.mutate({ key: k, parentKey: null, beforeKey: null }) }}
          className="rounded-md border-2 border-dashed border-border p-3 text-center text-sm text-muted-foreground"
        >
          Drop here to make top level
        </div>
      )}
    </div>
  )
}
