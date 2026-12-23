import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArtifactPreviewDialog, type Preview } from '@/components/ArtifactPreviewDialog'
import { NodeAnchor } from '@/components/NodeAnchor'
import { ArtifactPanel } from '@/components/ArtifactPanel'
import { StatusBadge } from '@/components/NodeBits'
import { ContextMarker } from '@/components/orgchart/ContextMarker'
import { OrgBox } from '@/components/orgchart/OrgBox'
import { Button } from '@/components/ui/button'
import { prop } from '@/lib/agents'
import { collectArtifacts } from '@/lib/artifacts'
import { foldAll, orgChildren, spreadTopLevel,type OrgNode } from '@/lib/orgchart'
import { useNow } from '@/lib/time'
import { waitingOnYou, type WorkModel } from '@/lib/workstream'
import { cn } from '@/lib/utils'
import './orgchart.css'

const MIN_ZOOM = 0.3
const MAX_ZOOM = 1.5
const clamp = (zoom: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))

/** A top-down tree of who is doing what: orchestrator, work, then agents. */
export function OrgChart({ model, stopped, toolbarHost }: {
  model: WorkModel
  stopped?: boolean
  /** Where on the page to put the chart's buttons; above the chart when there is nowhere. */
  toolbarHost?: HTMLElement | null
}) {
  const now = useNow()
  // Only what the user has toggled; everything else follows the default, so it stays right as statuses change.
  const [toggled, setToggled] = useState<Record<string, boolean>>({})
  const [zoom, setZoom] = useState(1)
  const viewport = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLDivElement>(null)

  const { root } = model
  const branches = orgChildren(root)
  const spread = spreadTopLevel(branches)
  const asked = new Map(waitingOnYou(model).map((a) => [a.node.key, a.kind]))
  const [preview, setPreview] = useState<Preview>()
  const rootArtifacts = collectArtifacts([root])

  const fit = () => {
    if (!viewport.current || !canvas.current) return
    const natural = canvas.current.getBoundingClientRect().width / zoom
    setZoom(clamp(viewport.current.clientWidth / natural))
  }

  const branch = (entry: OrgNode): React.ReactNode => {
    const { node, children } = entry
    const done = model.closed(node.status)
    const holder = model.holders?.has(node.key) ?? false
    // A holder is only there for what is under it, so it starts open.
    const collapsed = toggled[node.key] ?? (done && !holder)
    const artifacts = collectArtifacts([node])
    const count = artifacts.length + children.length
    return (
      <li key={node.key}>
        <OrgBox entry={entry} count={count} done={done} dimmed={holder} collapsed={collapsed} now={now}
          asked={asked.get(node.key)} onToggle={() => setToggled((t) => ({ ...t, [node.key]: !collapsed }))} />
        {!collapsed && count > 0 && (
          <ul className="org-stack">
            {artifacts.map((a) => (
              <li key={a.key} className="org-leaf"><ArtifactPanel artifact={a} onPreview={setPreview} /></li>
            ))}
            {children.map(branch)}
          </ul>
        )}
      </li>
    )
  }

  const toolbar = (
    <div className="flex flex-wrap items-center justify-end gap-1">
      <Button variant="outline" size="sm" onClick={() => setToggled(foldAll(branches, false))}>Expand all</Button>
      <Button variant="outline" size="sm" className="mr-3" onClick={() => setToggled(foldAll(branches, true))}>Collapse all</Button>
      <Button variant="outline" size="sm" aria-label="Zoom out" onClick={() => setZoom(clamp(zoom - 0.1))}>−</Button>
      <Button variant="ghost" size="sm" title="Back to full size" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</Button>
      <Button variant="outline" size="sm" aria-label="Zoom in" onClick={() => setZoom(clamp(zoom + 0.1))}>+</Button>
      <Button variant="outline" size="sm" onClick={fit}>Fit width</Button>
    </div>
  )

  return (
    <div className="space-y-2">
      {toolbarHost ? createPortal(toolbar, toolbarHost) : toolbar}
      <div ref={viewport} className="overflow-auto pb-3">
        {/* w-max with auto margins: centred when it fits, scrolls from the left edge when it does not. */}
        <div ref={canvas} className="org-chart mx-auto w-max text-center" style={{ zoom }}>
          <NodeAnchor nodeKey={root.key}
            className={cn('inline-block w-64 rounded-md border-2 px-3 py-2 text-xs shadow-sm hover:ring-2 hover:ring-ring',
              stopped ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/50' : 'border-violet-500 bg-violet-50 dark:bg-violet-950/50')}>
            <div className="flex items-center justify-center gap-1 text-muted-foreground">Orchestrator<ContextMarker node={root} /></div>
            <div className="truncate text-sm font-semibold">{prop(root, 'orchestrator') ?? 'not recorded'}</div>
            {stopped && <div className="font-medium text-amber-700 dark:text-amber-300">not running</div>}
            <div className="mt-1 flex items-center justify-center gap-2">
              <span className="truncate">{root.title}</span><StatusBadge status={root.status} />
            </div>
          </NodeAnchor>
          {/* The orchestrator's own are centred under it, so the line to the work still runs down the middle. */}
          {rootArtifacts.map((a) => (
            <ArtifactPanel key={a.key} artifact={a} onPreview={setPreview} className="mx-auto mt-1 w-64" />
          ))}
          {branches.length === 0 && <p className="pt-3 text-sm text-muted-foreground">No work planned yet.</p>}
          {branches.length > 0 && (spread
            ? <ul className="org-spread text-left">{branches.map(branch)}</ul>
            : <div><ul className="org-stack org-root-stack">{branches.map(branch)}</ul></div>)}
        </div>
      </div>
      <ArtifactPreviewDialog preview={preview} onClose={() => setPreview(undefined)} />
    </div>
  )
}
