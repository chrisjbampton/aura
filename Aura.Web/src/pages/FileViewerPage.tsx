import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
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

function MarkdownViewer({ folder, filename }: { folder: string; filename: string }) {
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

  if (isLoading) return <div className="p-8 text-muted-foreground">Loading…</div>
  if (error) return <div className="p-8 text-red-600 dark:text-red-400">Failed to load file.</div>

  return (
    <div className="px-8 py-6 max-w-4xl mx-auto prose prose-slate
      prose-headings:font-semibold prose-headings:tracking-tight
      prose-h1:text-2xl prose-h2:text-xl prose-h3:text-base
      prose-code:bg-muted prose-code:rounded prose-code:px-1 prose-code:py-0.5 prose-code:text-sm prose-code:font-mono prose-code:before:content-none prose-code:after:content-none
      prose-pre:bg-muted prose-pre:border prose-pre:rounded-md
      prose-table:text-sm
      prose-a:text-blue-600 prose-a:no-underline hover:prose-a:underline
      prose-blockquote:text-muted-foreground">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{text ?? ''}</ReactMarkdown>
    </div>
  )
}

function PlainViewer({ folder, filename }: { folder: string; filename: string }) {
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

  if (isLoading) return <div className="p-8 text-muted-foreground">Loading…</div>
  if (error) return <div className="p-8 text-red-600 dark:text-red-400">Failed to load file.</div>

  return (
    <pre className="p-8 text-sm font-mono whitespace-pre-wrap break-words leading-relaxed">
      {text}
    </pre>
  )
}

export function FileViewerPage() {
  const { folder, filename } = useParams<{ folder: string; filename: string }>()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  const taskId = searchParams.get('task')

  if (!folder || !filename) return <div className="p-8 text-muted-foreground">Invalid path.</div>

  const ext = filename.split('.').pop()?.toLowerCase()
  const isHtml = ext === 'html' || ext === 'htm'
  const isMarkdown = ext === 'md'
  const rawUrl = getWorkItemFileUrl(folder, filename)

  const backLabel = taskId ? `← Task #${taskId}` : '← Back'
  const backPath = taskId ? `/tasks/${taskId}` : -1

  return (
    <div className="flex flex-col h-screen bg-background">
      {/* Top bar */}
      <div className="flex items-center gap-3 px-4 py-2 border-b bg-muted/30 shrink-0 text-sm">
        <button
          onClick={() => typeof backPath === 'number' ? navigate(backPath as -1) : navigate(backPath)}
          className="text-muted-foreground hover:text-foreground transition-colors"
        >
          {backLabel}
        </button>
        <span className="text-muted-foreground/40">|</span>
        <span className="text-muted-foreground font-mono text-xs truncate">{folder}</span>
        <span className="text-muted-foreground/60">/</span>
        <span className="font-medium text-xs flex items-center gap-1">
          {fileIcon(filename)} {filename}
        </span>
        <a
          href={rawUrl}
          target="_blank"
          rel="noreferrer"
          className="ml-auto text-xs text-blue-600 dark:text-blue-400 hover:underline shrink-0"
        >
          Open raw ↗
        </a>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto">
        {isHtml ? (
          <SandboxedFrame
            src={rawUrl}
            className="w-full h-full border-0 block"
            title={filename}
          />
        ) : isMarkdown ? (
          <MarkdownViewer folder={folder} filename={filename} />
        ) : (
          <PlainViewer folder={folder} filename={filename} />
        )}
      </div>
    </div>
  )
}
