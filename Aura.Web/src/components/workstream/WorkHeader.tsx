import { NodeAnchor } from '@/components/NodeAnchor'
import { StatusBadge, TypeBadge } from '@/components/NodeBits'
import { ProgressBar } from '@/components/workstream/ProgressBar'
import type { WorkModel } from '@/lib/workstream'

/** Title, status and how far the work items under it have got. */
export function WorkHeader({ model }: { model: WorkModel }) {
  const { root } = model
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-semibold">{root.title}</h1>
        <StatusBadge status={root.status} />
        <TypeBadge type={root.type} />
        <NodeAnchor nodeKey={root.key} className="font-mono text-xs text-muted-foreground hover:underline">{root.key}</NodeAnchor>
      </div>
      <ProgressBar model={model} />
    </div>
  )
}
