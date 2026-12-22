import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { listWorkItems, getWorkItemFileUrl, archiveWorkItemFolder } from '../api/files'
import type { WorkItemFolder } from '../types/aura'
import { NodeAnchor } from '@/components/NodeAnchor'
import { SandboxedFrame } from '@/components/SandboxedFrame'

const KNOWN_FILES = ['overview.md', 'investigation.md', 'implementation.md', 'report.html', 'handover.md'] as const
const TYPE_ORDER = ['defect', 'bug-fix', 'pr-update', 'pr-review', 'story', 'task', 'escalation']

const TYPE_COLORS: Record<string, string> = {
  defect: 'bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300',
  'bug-fix': 'bg-orange-100 dark:bg-orange-900/50 text-orange-700 dark:text-orange-300',
  'pr-update': 'bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300',
  'pr-review': 'bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300',
  story: 'bg-green-100 dark:bg-green-900/50 text-green-700 dark:text-green-300',
  task: 'bg-slate-100 dark:bg-slate-900/50 text-slate-700 dark:text-slate-300',
  escalation: 'bg-yellow-100 dark:bg-yellow-900/50 text-yellow-700 dark:text-yellow-300',
}

const FILE_LABELS: Record<string, string> = {
  'overview.md': 'overview',
  'investigation.md': 'investigation',
  'implementation.md': 'implementation',
  'report.html': 'report',
  'handover.md': 'handover',
}

function fileIcon(filename: string) {
  const ext = filename.split('.').pop()?.toLowerCase()
  if (ext === 'html' || ext === 'htm') return '🌐'
  if (ext === 'md') return '📝'
  if (ext === 'json') return '{ }'
  return '📄'
}

function FileViewer({ folder, filename }: { folder: string; filename: string }) {
  const ext = filename.split('.').pop()?.toLowerCase()
  const url = getWorkItemFileUrl(folder, filename)

  if (ext === 'html' || ext === 'htm') {
    return (
      <SandboxedFrame
        src={url}
        className="w-full h-full border-0"
        title={filename}
      />
    )
  }

  const { data: text, isLoading, error } = useQuery({
    queryKey: ['file', folder, filename],
    queryFn: async () => {
      const res = await fetch(url)
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
      return res.text()
    },
  })

  if (isLoading) return <div className="p-4 text-muted-foreground text-sm">Loading...</div>
  if (error) return <div className="p-4 text-red-600 dark:text-red-400 text-sm">Failed to load file.</div>

  if (ext === 'md') {
    return (
      <div className="px-5 py-4 overflow-auto h-full prose prose-sm prose-slate max-w-none
        prose-headings:font-semibold prose-headings:tracking-tight
        prose-h1:text-xl prose-h2:text-base prose-h3:text-sm
        prose-code:bg-muted prose-code:rounded prose-code:px-1 prose-code:py-0.5 prose-code:text-xs prose-code:font-mono prose-code:before:content-none prose-code:after:content-none
        prose-pre:bg-muted prose-pre:border prose-pre:rounded-md
        prose-table:text-xs prose-th:font-semibold
        prose-a:text-blue-600 prose-a:no-underline hover:prose-a:underline
        prose-blockquote:text-muted-foreground">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{text ?? ''}</ReactMarkdown>
      </div>
    )
  }

  return (
    <pre className="p-4 text-xs overflow-auto h-full whitespace-pre-wrap break-words font-mono leading-relaxed">
      {text}
    </pre>
  )
}

export function DocsBrowser() {
  const [selected, setSelected] = useState<{ folder: string; filename: string } | null>(null)
  const [selectedFolder, setSelectedFolder] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [activeType, setActiveType] = useState<string>('all')
  const qc = useQueryClient()
  const archive = useMutation({
    mutationFn: archiveWorkItemFolder,
    onSuccess: (_, folder) => {
      setSelected((s) => (s?.folder === folder ? null : s))
      setSelectedFolder((f) => (f === folder ? null : f))
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['workitems'] }),
  })

  const { data, isLoading } = useQuery({
    queryKey: ['workitems'],
    queryFn: listWorkItems,
  })

  const types = useMemo(() => {
    if (!data) return ['all']
    const found = new Set(data.map((d) => d.taskType ?? 'unknown'))
    return ['all', ...TYPE_ORDER.filter((t) => found.has(t)), ...[...found].filter((t) => !TYPE_ORDER.includes(t))]
  }, [data])

  const filtered = useMemo(() => {
    if (!data) return []
    const q = search.toLowerCase()
    return data.filter((item) => {
      if (activeType !== 'all' && item.taskType !== activeType) return false
      if (q && !item.folder.toLowerCase().includes(q) && !(item.nodeTitle ?? '').toLowerCase().includes(q)) return false
      return true
    })
  }, [data, search, activeType])

  const grouped = useMemo((): [string, WorkItemFolder[]][] | null => {
    if (activeType !== 'all') return null
    const map = new Map<string, WorkItemFolder[]>()
    for (const item of filtered) {
      const key = item.taskType ?? 'unknown'
      if (!map.has(key)) map.set(key, [])
      map.get(key)!.push(item)
    }
    const ordered: [string, WorkItemFolder[]][] = []
    for (const t of [...TYPE_ORDER, 'unknown']) {
      if (map.has(t)) ordered.push([t, map.get(t)!])
    }
    return ordered
  }, [filtered, activeType])

  function openFile(folder: string, filename: string, e: React.MouseEvent) {
    e.stopPropagation()
    setSelectedFolder(folder)
    setSelected({ folder, filename })
  }

  function selectFolder(folder: string) {
    setSelectedFolder(folder)
    setSelected(null)
  }

  const folderItem = selectedFolder ? data?.find((d) => d.folder === selectedFolder) : undefined

  function renderItem(item: WorkItemFolder) {
    return (
      <div
        key={item.folder}
        onClick={() => selectFolder(item.folder)}
        className={`flex items-center gap-2 px-3 py-1.5 text-xs border-b border-border/40 hover:bg-accent/50 group cursor-pointer ${
          selectedFolder === item.folder ? 'bg-accent' : ''
        }`}
      >
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); selectFolder(item.folder) }}
          className={`shrink-0 rounded px-1 py-0.5 text-sm leading-none hover:bg-accent ${
            selectedFolder === item.folder && !selected ? 'bg-primary/15' : ''
          }`}
          title="List the files in this folder"
        >
          📄
        </button>

        {/* A matched folder is identified by its node key; an unmatched one has nothing else, so it keeps its name. */}
        {item.nodeKey ? (
          <NodeAnchor
            nodeKey={item.nodeKey}
            onClick={(e) => e.stopPropagation()}
            className="font-mono text-blue-600 dark:text-blue-400 hover:underline flex-1 min-w-0 truncate"
            title={`${item.nodeKey}${item.nodeStatus ? ` (${item.nodeStatus})` : ''}: ${item.nodeTitle ?? ''}`}
          >
            {item.nodeKey}
          </NodeAnchor>
        ) : (
          <span className="truncate flex-1 min-w-0 text-muted-foreground" title={`${item.folder} — no matching Aura node`}>
            {item.descSlug}
          </span>
        )}

        <div className="flex items-center gap-1 shrink-0">
          {KNOWN_FILES.map((kf) => {
            const exists = item.files.includes(kf)
            const isActive = selected?.folder === item.folder && selected?.filename === kf
            return (
              <button
                key={kf}
                disabled={!exists}
                onClick={(e) => exists && openFile(item.folder, kf, e)}
                className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors ${
                  !exists
                    ? 'text-muted-foreground/30 cursor-default'
                    : isActive
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted hover:bg-accent cursor-pointer'
                }`}
                title={exists ? `View ${kf}` : `${kf} not present`}
              >
                {FILE_LABELS[kf]}
              </button>
            )
          })}
        </div>

        <button
          onClick={(e) => { e.stopPropagation(); archive.mutate(item.folder) }}
          disabled={archive.isPending}
          className="shrink-0 opacity-0 group-hover:opacity-100 text-[10px] text-muted-foreground hover:text-foreground px-1.5 py-0.5 rounded border border-border/60 transition-all disabled:opacity-40"
          title="Move this folder to story-archive"
        >
          {archive.isPending && archive.variables === item.folder ? '…' : 'archive'}
        </button>
      </div>
    )
  }

  return (
    <div className="flex h-[calc(100vh-4rem)] gap-0 -m-6">
      {/* Left panel */}
      <div className="w-[480px] shrink-0 border-r flex flex-col overflow-hidden bg-background">
        <div className="px-3 py-3 border-b space-y-2">
          <div className="flex items-center justify-between">
            <h1 className="text-sm font-semibold">Work Item Docs</h1>
            {data && (
              <span className="text-xs text-muted-foreground">
                {filtered.length}{filtered.length !== data.length ? ` / ${data.length}` : ''}
              </span>
            )}
          </div>
          <input
            type="text"
            placeholder="Search folders…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full text-xs px-2 py-1.5 rounded border border-input bg-background focus:outline-none focus:ring-1 focus:ring-ring"
          />
        </div>

        <div className="px-2 py-2 border-b flex gap-1 flex-wrap">
          {types.map((t) => (
            <button
              key={t}
              onClick={() => setActiveType(t)}
              className={`px-2 py-0.5 rounded-full text-[10px] font-medium transition-colors ${
                activeType === t
                  ? 'bg-primary text-primary-foreground'
                  : t === 'all'
                  ? 'bg-muted text-muted-foreground hover:bg-accent'
                  : (TYPE_COLORS[t] ?? 'bg-muted text-muted-foreground') + ' hover:opacity-80'
              }`}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto">
          {archive.error && <p className="px-3 py-2 text-xs text-red-600 dark:text-red-400">{(archive.error as Error).message}</p>}
          {isLoading && <p className="px-3 py-2 text-xs text-muted-foreground">Loading...</p>}

          {!isLoading && filtered.length === 0 && (
            <p className="px-3 py-4 text-xs text-muted-foreground text-center">
              {data && data.length === 0
                ? <>No docs folders found. Set the docs folder on the <Link to="/settings" className="underline">Settings</Link> page.</>
                : 'No folders match.'}
            </p>
          )}

          {grouped
            ? grouped.map(([type, items]) => (
                <div key={type}>
                  <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground bg-muted/40 border-b flex items-center gap-1.5">
                    <span className={`inline-block px-1.5 py-0.5 rounded ${TYPE_COLORS[type] ?? 'bg-muted'}`}>
                      {type}
                    </span>
                    <span>{items.length}</span>
                  </div>
                  {items.map(renderItem)}
                </div>
              ))
            : filtered.map(renderItem)}
        </div>
      </div>

      {/* Right panel */}
      <div className="flex-1 overflow-hidden">
        {selected ? (
          <div className="h-full flex flex-col">
            <div className="px-4 py-2 border-b flex items-center gap-2 bg-background shrink-0">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="text-xs text-muted-foreground truncate hover:underline"
                title="Back to the folder's file list"
              >
                {selected.folder}
              </button>
              <span className="text-muted-foreground">/</span>
              <span className="text-xs font-medium">{selected.filename}</span>
              <a
                href={getWorkItemFileUrl(selected.folder, selected.filename)}
                target="_blank"
                rel="noreferrer"
                className="ml-auto text-xs text-blue-600 dark:text-blue-400 hover:underline shrink-0"
              >
                Open raw ↗
              </a>
            </div>
            <div className="flex-1 overflow-auto">
              <FileViewer folder={selected.folder} filename={selected.filename} />
            </div>
          </div>
        ) : folderItem ? (
          <div className="h-full overflow-auto px-6 py-5">
            <div className="flex items-baseline gap-3">
              <h2 className="text-base font-semibold truncate">{folderItem.folder}</h2>
              {folderItem.nodeKey && (
                <NodeAnchor nodeKey={folderItem.nodeKey} className="font-mono text-xs text-blue-600 dark:text-blue-400 hover:underline shrink-0">
                  {folderItem.nodeKey}
                </NodeAnchor>
              )}
            </div>
            {folderItem.nodeTitle && <p className="text-sm text-muted-foreground mt-0.5">{folderItem.nodeTitle}</p>}
            <p className="text-xs text-muted-foreground mt-3 mb-1">
              {folderItem.files.length} {folderItem.files.length === 1 ? 'file' : 'files'}
            </p>
            <div className="rounded-md border border-border">
              {folderItem.files.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={(e) => openFile(folderItem.folder, f, e)}
                  className="flex w-full items-center gap-2 px-3 py-2 text-sm text-left border-b border-border last:border-b-0 hover:bg-accent"
                >
                  <span className="w-6 shrink-0 text-center">{fileIcon(f)}</span>
                  <span className="truncate">{f}</span>
                </button>
              ))}
              {folderItem.files.length === 0 && <p className="px-3 py-3 text-sm text-muted-foreground">This folder has no files.</p>}
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center h-full text-muted-foreground">
            <div className="text-center">
              <p className="text-lg">Select a folder</p>
              <p className="text-sm mt-1">Click a row to list its files, or a file badge to preview it here.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
