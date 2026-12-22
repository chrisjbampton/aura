import { useState } from 'react'
import { ArtifactRow } from '@/components/ArtifactList'
import { ArtifactPreviewDialog, type Preview } from '@/components/ArtifactPreviewDialog'
import { NodeAnchor } from '@/components/NodeAnchor'
import type { ContextInput } from '@/types/nodes'

/** The artifacts handed to an agent along with the context, each saying which level set it. */
export function InputList({ inputs, nodeKey }: { inputs: ContextInput[]; nodeKey: string }) {
  const [preview, setPreview] = useState<Preview>()
  if (inputs.length === 0) return null
  return (
    <section className="rounded-md border border-border p-3">
      <h3 className="text-xs font-medium text-muted-foreground">Inputs ({inputs.length})</h3>
      {inputs.map((i) => (
        <ArtifactRow key={i.key} onPreview={setPreview} artifact={{ key: i.key, title: i.title, kind: i.kind ?? 'other', target: i.target }}>
          <div className="text-xs text-muted-foreground">
            From {i.from.type}{' '}
            <NodeAnchor nodeKey={i.from.key} className="hover:underline"><span className="font-mono">{i.from.key}</span>: {i.from.title}</NodeAnchor>
            {i.from.key === nodeKey && ' (this node)'}
          </div>
        </ArtifactRow>
      ))}
      <ArtifactPreviewDialog preview={preview} onClose={() => setPreview(undefined)} />
    </section>
  )
}
