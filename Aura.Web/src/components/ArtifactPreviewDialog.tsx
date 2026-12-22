import { useQuery } from '@tanstack/react-query'
import { ExternalLink } from 'lucide-react'
import { getPreviewText, htmlPreviewUrl, previewUrl } from '@/api/preview'
import { Markdown } from '@/components/Markdown'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export interface Preview {
  title: string
  how: 'markdown' | 'image' | 'html'
  path: string
}

function MarkdownPreview({ path }: { path: string }) {
  const { data, isLoading, error } = useQuery({ queryKey: ['preview', path], queryFn: () => getPreviewText(path) })
  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>
  if (error) return <p className="text-sm text-destructive">{(error as Error).message}</p>
  return <Markdown>{data ?? ''}</Markdown>
}

/** An agent wrote the page: scripts run, but without allow-same-origin it cannot reach Aura. */
function HtmlPreview({ path, title }: { path: string; title: string }) {
  return (
    <iframe
      src={htmlPreviewUrl(path)}
      title={title}
      sandbox="allow-scripts allow-popups allow-downloads"
      referrerPolicy="no-referrer"
      className="h-full w-full rounded-md border border-border bg-white"
    />
  )
}

function PreviewBody({ preview: { how, path, title } }: { preview: Preview }) {
  if (how === 'html') return <HtmlPreview path={path} title={title} />
  if (how === 'markdown') return <MarkdownPreview path={path} />
  return <img src={previewUrl(path)} alt={title} className="mx-auto max-w-full" />
}

/** A document, image or HTML report from an allowed root, shown in a dialog. Closed when preview is undefined. */
export function ArtifactPreviewDialog({ preview, onClose }: { preview?: Preview; onClose: () => void }) {
  return (
    <Dialog open={!!preview} onOpenChange={(open) => { if (!open) onClose() }}>
      {preview && (
        <DialogContent className={`grid-rows-[auto_minmax(0,1fr)] ${preview.how === 'html' ? 'h-[92vh] max-w-[95vw]' : 'max-w-4xl max-h-[85vh]'}`}>
          <DialogHeader>
            <DialogTitle className="pr-6">{preview.title}</DialogTitle>
            <DialogDescription className="font-mono text-xs break-all">{preview.path}</DialogDescription>
            {preview.how === 'html' && (
              <a href={htmlPreviewUrl(preview.path)} target="_blank" rel="noreferrer" className="flex w-fit items-center gap-1 text-sm hover:underline">
                <ExternalLink size={14} /> Open in new tab
              </a>
            )}
          </DialogHeader>
          <div className="overflow-auto">
            <PreviewBody preview={preview} />
          </div>
        </DialogContent>
      )}
    </Dialog>
  )
}
