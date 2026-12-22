import { useState, type ReactNode } from 'react'
import { AppWindow, ExternalLink, FileText, ImageOff, LayoutGrid } from 'lucide-react'
import { previewUrl } from '@/api/preview'
import { ArtifactPreviewDialog, type Preview } from '@/components/ArtifactPreviewDialog'
import { classifyTarget, groupByKind, type Artifact } from '@/lib/artifacts'
import { NodeAnchor } from '@/components/NodeAnchor'

function Thumbnail({ path, title }: { path: string; title: string }) {
  const [failed, setFailed] = useState(false)
  if (failed) {
    return <span title="Cannot be previewed (see the allowed document roots on the Settings page)"><ImageOff size={16} className="text-muted-foreground" /></span>
  }
  return <img src={previewUrl(path)} alt={title} onError={() => setFailed(true)} className="h-16 w-24 rounded border border-border object-cover" />
}

/** A long local path is cut to its last folders so the file name stays visible; URLs read from the front. */
function shortTarget(target: string): string {
  if (/^https?:/i.test(target)) return target
  const parts = target.split(/[\\/]/)
  return parts.length > 3 ? `…/${parts.slice(-2).join('/')}` : target
}

/** A report to look through, or a sheet of pictures to compare. */
function HtmlIcon({ kind }: { kind: string }) {
  const Icon = kind === 'contact-sheet' ? LayoutGrid : AppWindow
  return <Icon size={16} className="mt-0.5 text-muted-foreground" />
}

/** One artifact, opening the way its target allows; `children` adds a line under it. */
export function ArtifactRow({ artifact, showSources = false, onPreview, children }: {
  artifact: Omit<Artifact, 'sources'> & { sources?: string[] }
  showSources?: boolean
  onPreview: (p: Preview) => void
  children?: ReactNode
}) {
  const target = classifyTarget(artifact.target)
  const open = target.how === 'markdown' || target.how === 'image' || target.how === 'html'
    ? () => onPreview({ title: artifact.title, how: target.how, path: target.path })
    : undefined

  return (
    <div className="flex items-start gap-3 py-2 border-b border-border last:border-0 text-sm">
      {target.how === 'image'
        ? <button type="button" onClick={open} aria-label={`Open ${artifact.title}`}><Thumbnail path={target.path} title={artifact.title} /></button>
        : target.how === 'web'
          ? <ExternalLink size={16} className="mt-0.5 text-muted-foreground" />
          : target.how === 'html'
            ? <HtmlIcon kind={artifact.kind} />
          : <FileText size={16} className="mt-0.5 text-muted-foreground" />}
      <div className="flex-1 min-w-0">
        {target.how === 'web'
          ? <a href={target.url} target="_blank" rel="noreferrer" className="font-medium hover:underline">{artifact.title}</a>
          : open
            ? <button type="button" onClick={open} className="font-medium text-left hover:underline">{artifact.title}</button>
            : <span className="font-medium">{artifact.title}</span>}
        <div className="truncate font-mono text-xs text-muted-foreground" title={artifact.target}>
          {artifact.target ? shortTarget(artifact.target) : 'no target'}
        </div>
        <div className="flex flex-wrap gap-2 font-mono text-xs text-muted-foreground">
          {showSources && artifact.sources?.map((s) => <NodeAnchor key={s} nodeKey={s} className="hover:underline">{s}</NodeAnchor>)}
          <NodeAnchor nodeKey={artifact.key} className="hover:underline" title="The reference node">{artifact.key}</NodeAnchor>
        </div>
        {children}
      </div>
    </div>
  )
}

/** Artifacts grouped by kind, each opening the way its target allows. */
export function ArtifactList({ artifacts, showSources = false }: { artifacts: Artifact[]; showSources?: boolean }) {
  const [preview, setPreview] = useState<Preview>()
  if (artifacts.length === 0) return <p className="text-sm text-muted-foreground">None.</p>
  return (
    <div className="space-y-3">
      {groupByKind(artifacts).map(([kind, items]) => (
        <div key={kind}>
          <div className="text-xs font-medium text-muted-foreground">{kind} ({items.length})</div>
          {items.map((a) => <ArtifactRow key={a.key} artifact={a} showSources={showSources} onPreview={setPreview} />)}
        </div>
      ))}
      <ArtifactPreviewDialog preview={preview} onClose={() => setPreview(undefined)} />
    </div>
  )
}
