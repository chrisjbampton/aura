import { useState } from 'react'
import { AnswerControls } from '@/components/answer/AnswerControls'
import { ArtifactPanel } from '@/components/ArtifactPanel'
import { ArtifactPreviewDialog, type Preview } from '@/components/ArtifactPreviewDialog'
import { NodeLink, StatusBadge } from '@/components/NodeBits'
import { collectArtifacts } from '@/lib/artifacts'
import type { Attention } from '@/lib/workstream'

/** What is stuck until the user does something, answerable where it is listed, beside what it asks them to read. */
export function WaitingBanner({ items }: { items: Attention[] }) {
  const [preview, setPreview] = useState<Preview>()
  if (items.length === 0) return null
  return (
    <div className="rounded-md border border-orange-300 dark:border-orange-800 bg-orange-50 dark:bg-orange-950/40 p-3 space-y-2">
      <div className="text-sm font-semibold text-orange-900 dark:text-orange-300">Waiting on you ({items.length})</div>
      {items.map(({ node, kind, question, reason }) => {
        const artifacts = collectArtifacts([node])
        return (
          <div key={node.key} className="space-y-2 border-t border-orange-200 dark:border-orange-900 pt-2 first:border-0">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <StatusBadge status={node.status} />
              <NodeLink node={node} />
              {!question && <span className="text-xs text-muted-foreground">{reason}</span>}
            </div>
            {question && <p className="max-w-2xl whitespace-pre-wrap text-sm font-medium text-foreground">{question}</p>}
            {artifacts.length > 0 && (
              <div className="max-w-2xl space-y-1">
                {artifacts.map((a) => <ArtifactPanel key={a.key} artifact={a} onPreview={setPreview} className="w-full" />)}
              </div>
            )}
            <div className="max-w-2xl"><AnswerControls node={node} kind={kind} /></div>
          </div>
        )
      })}
      <ArtifactPreviewDialog preview={preview} onClose={() => setPreview(undefined)} />
    </div>
  )
}
