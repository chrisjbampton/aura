import { useQuery } from '@tanstack/react-query'
import { getPreviewText, previewUrl } from '@/api/preview'
import { Markdown } from '@/components/Markdown'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export interface Preview {
  title: string
  how: 'markdown' | 'image'
  path: string
}

function MarkdownPreview({ path }: { path: string }) {
  const { data, isLoading, error } = useQuery({ queryKey: ['preview', path], queryFn: () => getPreviewText(path) })
  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>
  if (error) return <p className="text-sm text-destructive">{(error as Error).message}</p>
  return <Markdown>{data ?? ''}</Markdown>
}

/** A document or image from an allowed root, shown in a dialog. Closed when preview is undefined. */
export function ArtifactPreviewDialog({ preview, onClose }: { preview?: Preview; onClose: () => void }) {
  return (
    <Dialog open={!!preview} onOpenChange={(open) => { if (!open) onClose() }}>
      {preview && (
        <DialogContent className="max-w-4xl max-h-[85vh] grid-rows-[auto_minmax(0,1fr)]">
          <DialogHeader>
            <DialogTitle className="pr-6">{preview.title}</DialogTitle>
            <DialogDescription className="font-mono text-xs break-all">{preview.path}</DialogDescription>
          </DialogHeader>
          <div className="overflow-auto">
            {preview.how === 'markdown'
              ? <MarkdownPreview path={preview.path} />
              : <img src={previewUrl(preview.path)} alt={preview.title} className="mx-auto max-w-full" />}
          </div>
        </DialogContent>
      )}
    </Dialog>
  )
}
