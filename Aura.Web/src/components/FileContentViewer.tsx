import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { getWorkItemFileUrl } from '../api/files'
import { SandboxedFrame } from '@/components/SandboxedFrame'

function fileIcon(filename: string) {
  const ext = filename.split('.').pop()?.toLowerCase()
  if (ext === 'html' || ext === 'htm') return '🌐'
  if (ext === 'md') return '📝'
  if (ext === 'json') return '{ }'
  return '📄'
}

function fileLabel(filename: string) {
  return filename.replace(/\.[^.]+$/, '').replace(/-/g, ' ')
}

interface MarkdownBodyProps {
  folder: string
  filename: string
}

function MarkdownBody({ folder, filename }: MarkdownBodyProps) {
  const url = getWorkItemFileUrl(folder, filename)
  const { data: text, isLoading, error } = useQuery({
    queryKey: ['file', folder, filename],
    queryFn: async () => {
      const res = await fetch(url)
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
      return res.text()
    },
    staleTime: 60_000,
  })

  if (isLoading) return <div className="px-5 py-4 text-sm text-muted-foreground">Loading…</div>
  if (error) return <div className="px-5 py-4 text-sm text-red-600 dark:text-red-400">Failed to load file.</div>

  return (
    <div className="px-5 py-4 prose prose-sm prose-slate max-w-none dark:prose-invert
      prose-headings:font-semibold prose-headings:tracking-tight
      prose-h1:text-xl prose-h2:text-base prose-h3:text-sm
      prose-code:bg-muted prose-code:rounded prose-code:px-1 prose-code:py-0.5 prose-code:text-xs prose-code:font-mono prose-code:before:content-none prose-code:after:content-none
      prose-pre:bg-muted prose-pre:border prose-pre:rounded-md
      prose-table:text-xs prose-th:font-semibold prose-td:align-top
      prose-a:text-blue-600 prose-a:no-underline hover:prose-a:underline
      prose-blockquote:border-l-muted prose-blockquote:text-muted-foreground">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{text ?? ''}</ReactMarkdown>
    </div>
  )
}

interface FileContentViewerProps {
  folder: string
  filename: string
  /** Start expanded. Default false. */
  defaultOpen?: boolean
}

export function FileContentViewer({ folder, filename, defaultOpen = false }: FileContentViewerProps) {
  const [open, setOpen] = useState(defaultOpen)
  const ext = filename.split('.').pop()?.toLowerCase()
  const isHtml = ext === 'html' || ext === 'htm'
  const isMarkdown = ext === 'md'
  const url = getWorkItemFileUrl(folder, filename)

  return (
    <div className="border rounded-md overflow-hidden">
      <div
        className="flex items-center gap-2 px-3 py-2 bg-muted/40 cursor-pointer hover:bg-muted/60 transition-colors select-none"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="text-base leading-none">{fileIcon(filename)}</span>
        <span className="text-sm font-medium flex-1">{fileLabel(filename)}</span>
        <span className="text-xs text-muted-foreground font-mono">{filename}</span>
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="text-xs text-blue-600 dark:text-blue-400 hover:underline shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          raw ↗
        </a>
        <span className="text-muted-foreground text-xs">{open ? '▲' : '▼'}</span>
      </div>

      {open && (
        <div className="border-t">
          {isHtml ? (
            <SandboxedFrame
              src={url}
              className="w-full border-0 block"
              style={{ height: '60vh' }}
              title={filename}
            />
          ) : isMarkdown ? (
            <MarkdownBody folder={folder} filename={filename} />
          ) : (
            <PlainBody folder={folder} filename={filename} />
          )}
        </div>
      )}
    </div>
  )
}

function PlainBody({ folder, filename }: { folder: string; filename: string }) {
  const url = getWorkItemFileUrl(folder, filename)
  const { data: text, isLoading, error } = useQuery({
    queryKey: ['file', folder, filename],
    queryFn: async () => {
      const res = await fetch(url)
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
      return res.text()
    },
    staleTime: 60_000,
  })

  if (isLoading) return <div className="px-5 py-4 text-sm text-muted-foreground">Loading…</div>
  if (error) return <div className="px-5 py-4 text-sm text-red-600 dark:text-red-400">Failed to load file.</div>

  return (
    <pre className="px-5 py-4 text-xs font-mono whitespace-pre-wrap break-words leading-relaxed overflow-auto max-h-96">
      {text}
    </pre>
  )
}
