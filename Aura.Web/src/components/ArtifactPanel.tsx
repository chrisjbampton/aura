// One artifact as a panel of a single line, in the artifacts' colour, that opens the way its target allows.
import { ArtifactIcon } from '@/components/ArtifactIcon'
import type { Preview } from '@/components/ArtifactPreviewDialog'
import { NodeAnchor } from '@/components/NodeAnchor'
import { classifyTarget, type Artifact } from '@/lib/artifacts'
import { cn } from '@/lib/utils'

// Pastel pink is the artifacts' own, and it can't be read as a warning.
const ROW = 'flex h-7 items-center gap-1.5 rounded border border-pink-300 bg-pink-100 px-2 text-left text-xs shadow-sm '
  + 'hover:ring-2 hover:ring-ring dark:border-pink-800 dark:bg-pink-950/50'

export function ArtifactPanel({ artifact, onPreview, className }: {
  artifact: Artifact
  onPreview: (p: Preview) => void
  className?: string
}) {
  const target = classifyTarget(artifact.target)
  const row = cn(ROW, className ?? 'w-56')
  const title = `${artifact.kind}: ${artifact.title}`
  const content = (
    <>
      <ArtifactIcon how={target.how} kind={artifact.kind} className="shrink-0 text-pink-700 dark:text-pink-300" />
      <span className="truncate">{artifact.title}</span>
    </>
  )

  if (target.how === 'web') {
    return <a href={target.url} target="_blank" rel="noreferrer" className={row} title={title}>{content}</a>
  }
  // Nothing to open, so it leads to the reference node.
  if (target.how === 'none') {
    return <NodeAnchor nodeKey={artifact.key} title={title} className={row}>{content}</NodeAnchor>
  }
  return (
    <button type="button" className={row} title={title}
      onClick={() => onPreview({ title: artifact.title, how: target.how, path: target.path })}>
      {content}
    </button>
  )
}
