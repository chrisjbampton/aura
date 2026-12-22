import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  addEdge, addEvent, addLink, deleteNode, getNode, listVocab, removeEdge, updateNode,
} from '@/api/nodes'
import type { EdgePeer, NodeDetail as Detail, UpdateBody } from '@/types/nodes'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Combobox } from '@/components/ui/combobox'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Markdown } from '@/components/Markdown'
import { StatusBadge, TypeBadge, Warnings } from '@/components/NodeBits'
import { useDonePrompt } from '@/components/DescendantsDialog'
import { ArtifactList } from '@/components/ArtifactList'
import { collectArtifacts } from '@/lib/artifacts'
import { hasWorkView, workViewHref } from '@/lib/work'
import { NodeAnchor } from '@/components/NodeAnchor'
import { fmtDate, fmtDateLong } from '@/lib/utils'

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Builds a merge patch (null = remove key) turning `oldV` into `newV`, since the API merges rather than replaces. */
function diffProps(oldV: Record<string, unknown> = {}, newV: Record<string, unknown> = {}): Record<string, unknown> {
  const patch: Record<string, unknown> = {}
  for (const k of Object.keys(oldV)) if (!(k in newV)) patch[k] = null
  for (const [k, v] of Object.entries(newV)) {
    const o = oldV[k]
    if (isObj(v) && isObj(o)) {
      const sub = diffProps(o, v)
      if (Object.keys(sub).length) patch[k] = sub
    } else if (JSON.stringify(v) !== JSON.stringify(o)) patch[k] = v
  }
  return patch
}

function EdgeList({ title, edges, onRemove }: { title: string; edges: EdgePeer[]; onRemove?: (e: EdgePeer) => void }) {
  if (edges.length === 0) return null
  return (
    <div className="space-y-1">
      <div className="text-xs font-medium text-muted-foreground">{title}</div>
      {edges.map((e) => (
        <div key={`${e.type}-${e.key}`} className="flex items-center gap-2 text-sm">
          <span className="rounded bg-secondary px-1.5 py-0.5 text-xs">{e.type}</span>
          <NodeAnchor nodeKey={e.key} className="flex-1 min-w-0 truncate hover:underline">
            <span className="font-mono text-xs text-muted-foreground mr-1">{e.key}</span>{e.title}
          </NodeAnchor>
          <StatusBadge status={e.status} />
          {onRemove && <button className="text-xs text-muted-foreground hover:text-destructive" onClick={() => onRemove(e)}>remove</button>}
        </div>
      ))}
    </div>
  )
}

/** Everything about one node, editable. Shown as a page and in the node modal. */
export function NodeDetailView({ nodeKey: key, onDeleted }: { nodeKey: string; onDeleted: () => void }) {
  const qc = useQueryClient()
  const { data, isLoading, error: loadError } = useQuery({ queryKey: ['node', key], queryFn: () => getNode(key) })
  const { data: vocab } = useQuery({ queryKey: ['vocab'], queryFn: listVocab, staleTime: 5 * 60_000 })
  // Held here, not in Editor: Editor remounts on every version change, which would wipe a warning the instant it appears.
  const [warnings, setWarnings] = useState<string[]>()
  const [error, setError] = useState<string>()

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>
  if (loadError || !data) return <p className="text-sm text-destructive">{(loadError as Error | null)?.message ?? 'Not found'}</p>
  // Keyed on version so the form resets whenever the node changes underneath it.
  return <Editor key={`${data.node.key}-${data.node.version}`} data={data} vocab={vocab} onChanged={() => qc.invalidateQueries()} onDeleted={onDeleted}
    warnings={warnings} setWarnings={setWarnings} error={error} setError={setError} />
}

function Editor({ data, vocab, onChanged, onDeleted, warnings, setWarnings, error, setError }: {
  data: Detail
  vocab?: Awaited<ReturnType<typeof listVocab>>
  onChanged: () => void
  onDeleted: () => void
  warnings?: string[]
  setWarnings: (w?: string[]) => void
  error?: string
  setError: (e?: string) => void
}) {
  const { node, edges, events } = data
  const [title, setTitle] = useState(node.title)
  const [status, setStatus] = useState(node.status ?? '')
  const [priority, setPriority] = useState(String(node.priority ?? 0))
  const [tags, setTags] = useState(node.tags ?? '')
  const [body, setBody] = useState(node.body ?? '')
  const [editBody, setEditBody] = useState(false)
  const [props, setProps] = useState(JSON.stringify(node.properties ?? {}, null, 2))
  const [propsError, setPropsError] = useState<string>()
  const [note, setNote] = useState('')
  const [relType, setRelType] = useState('')
  const [relTarget, setRelTarget] = useState('')
  const [link, setLink] = useState({ type: 'pr', title: '', url: '' })

  const run = useMutation({
    mutationFn: (fn: () => Promise<{ warnings?: string[] } | void>) => fn(),
    onSuccess: (res) => { setWarnings(res?.warnings); setError(undefined); onChanged() },
    onError: (e: Error & { conflict?: boolean }) => {
      setError(e.conflict ? 'This node changed since you opened it (an agent may have edited it). Reloading…' : e.message)
      if (e.conflict) onChanged()
    },
  })

  const donePrompt = useDonePrompt()
  const update = (body: UpdateBody) => run.mutate(
    () => updateNode(node.key, { ...body, expectedVersion: node.version }),
    { onSuccess: () => donePrompt.offer(node.key, body.status) },
  )

  const statuses = (vocab?.statuses ?? []).filter((s) => !s.appliesTo || s.appliesTo === node.type)
  const parentEdge = edges.out.find((e) => e.type === 'parent')

  const saveDetails = () => {
    const b: UpdateBody = {}
    if (title !== node.title) b.title = title
    if (status !== (node.status ?? '')) b.status = status
    if (Number(priority) !== (node.priority ?? 0)) b.priority = Number(priority)
    if (tags !== (node.tags ?? '')) b.tags = tags
    if (Object.keys(b).length) update(b)
  }

  const saveProps = () => {
    let parsed: unknown
    try { parsed = JSON.parse(props || '{}') } catch (e) { setPropsError((e as Error).message); return }
    if (!isObj(parsed)) { setPropsError('Must be a JSON object'); return }
    setPropsError(undefined)
    const patch = diffProps(node.properties, parsed)
    if (Object.keys(patch).length) update({ properties: patch })
  }

  const detailsDirty = title !== node.title || status !== (node.status ?? '') ||
    Number(priority) !== (node.priority ?? 0) || tags !== (node.tags ?? '')

  return (
    <div className="max-w-6xl space-y-4">
      {donePrompt.dialog}
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Link to="/nodes" className="hover:underline">Nodes</Link><span>/</span>
        {parentEdge && <><NodeAnchor nodeKey={parentEdge.key} className="hover:underline">{parentEdge.key}</NodeAnchor><span>/</span></>}
        <span className="font-mono">{node.key}</span>
        <TypeBadge type={node.type} />
        {hasWorkView(node.type) && (
          <Link to={workViewHref(node)} className="ml-auto"><Button size="sm" variant="outline" tabIndex={-1}>Open work view</Button></Link>
        )}
        {node.snoozed && <span className="rounded bg-purple-100 dark:bg-purple-900/50 text-purple-800 dark:text-purple-300 px-1.5 py-0.5 text-xs">snoozed until {fmtDate(node.snoozedUntil!)}</span>}
      </div>

      {error && <div className="rounded-md border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 text-sm p-2">{error}</div>}
      <Warnings items={warnings} />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardContent className="pt-6 space-y-3">
              <Input value={title} onChange={(e) => setTitle(e.target.value)} className="text-lg font-semibold" />
              <div className="grid grid-cols-3 gap-3">
                <label className="text-xs text-muted-foreground space-y-1 block">Status
                  <Combobox value={status} onChange={setStatus} options={statuses.map((s) => s.value)} placeholder="free text" />
                </label>
                <label className="text-xs text-muted-foreground space-y-1 block">Priority
                  <select value={priority} onChange={(e) => setPriority(e.target.value)} className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm">
                    <option value="0">—</option>{[1, 2, 3, 4].map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </label>
                <label className="text-xs text-muted-foreground space-y-1 block">Tags
                  <Input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="a,b,c" />
                </label>
              </div>
              <div className="flex items-center gap-3">
                <Button size="sm" disabled={!detailsDirty || run.isPending} onClick={saveDetails}>Save</Button>
                <span className="text-xs text-muted-foreground">
                  Updated {fmtDateLong(node.updatedAt)}{node.sourceType && ` · from ${node.sourceType}: ${node.sourceId}`}
                  {node.syncedAt ? ` · synced ${fmtDate(node.syncedAt)}` : node.sourceType ? ' · never synced' : ''}
                </span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm">Body</CardTitle>
              {editBody
                ? <div className="flex gap-2">
                    <Button size="sm" variant="ghost" onClick={() => { setBody(node.body ?? ''); setEditBody(false) }}>Cancel</Button>
                    <Button size="sm" disabled={run.isPending} onClick={() => update({ body })}>Save</Button>
                  </div>
                : <Button size="sm" variant="ghost" onClick={() => setEditBody(true)}>Edit</Button>}
            </CardHeader>
            <CardContent>
              {editBody
                ? <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={10} className="font-mono text-xs" />
                : node.body ? <Markdown>{node.body}</Markdown> : <p className="text-sm text-muted-foreground">No body.</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm">Properties (JSON)</CardTitle>
              <Button size="sm" variant="ghost" disabled={run.isPending} onClick={saveProps}>Save</Button>
            </CardHeader>
            <CardContent className="space-y-1">
              <Textarea value={props} onChange={(e) => setProps(e.target.value)} rows={Math.min(14, Math.max(4, props.split('\n').length))} className="font-mono text-xs" />
              {propsError && <div className="text-xs text-destructive">{propsError}</div>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Artifacts</CardTitle></CardHeader>
            <CardContent><ArtifactList artifacts={collectArtifacts([{ key: node.key, edges }])} /></CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">History ({data.eventCount})</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (note.trim()) { run.mutate(() => addEvent(node.key, note.trim())); setNote('') } }}>
                <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note…" />
                <Button type="submit" size="sm" disabled={!note.trim()}>Add</Button>
              </form>
              {events.map((ev) => (
                <div key={ev.id} className="text-sm border-l-2 border-border pl-3">
                  <div className="text-xs text-muted-foreground">{fmtDateLong(ev.at)} · {ev.author ?? 'system'} · {ev.kind}</div>
                  <div className="whitespace-pre-wrap">{ev.text}</div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Relations</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <EdgeList title="This node →" edges={edges.out} onRemove={(e) => run.mutate(() => removeEdge(node.key, e.type, e.key))} />
              <EdgeList title="← Pointing at this node" edges={edges.in} />
              {edges.out.length + edges.in.length === 0 && <p className="text-sm text-muted-foreground">None.</p>}
              <form className="space-y-2 pt-2 border-t border-border" onSubmit={(e) => {
                e.preventDefault()
                if (relType.trim() && relTarget.trim()) { run.mutate(() => addEdge(node.key, relType.trim(), relTarget.trim())); setRelTarget('') }
              }}>
                <div className="text-xs text-muted-foreground">Add: {node.key} … </div>
                <div className="flex gap-2">
                  <Combobox value={relType} onChange={setRelType} options={(vocab?.relations ?? []).map((r) => r.value)} placeholder="parent, blocked-by…" className="w-36" />
                  <Input value={relTarget} onChange={(e) => setRelTarget(e.target.value)} placeholder="target key" />
                  <Button type="submit" size="sm">Add</Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Add reference</CardTitle></CardHeader>
            <CardContent>
              <form className="space-y-2" onSubmit={(e) => {
                e.preventDefault()
                if (link.title.trim() && (link.url.trim())) {
                  run.mutate(() => addLink(node.key, { type: link.type, title: link.title.trim(), url: link.url.trim() }))
                  setLink({ ...link, title: '', url: '' })
                }
              }}>
                <div className="flex gap-2">
                  <Combobox value={link.type} onChange={(v) => setLink({ ...link, type: v })} options={(vocab?.types ?? []).map((t) => t.value)} className="w-28" />
                  <Input value={link.title} onChange={(e) => setLink({ ...link, title: e.target.value })} placeholder="Title" />
                </div>
                <div className="flex gap-2">
                  <Input value={link.url} onChange={(e) => setLink({ ...link, url: e.target.value })} placeholder="URL" />
                  <Button type="submit" size="sm">Add</Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Snooze</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {[1, 3, 7, 14].map((d) => <Button key={d} size="sm" variant="outline" disabled={run.isPending} onClick={() => update({ snoozeDays: d })}>{d}d</Button>)}
              {node.snoozed && <Button size="sm" variant="ghost" onClick={() => update({ unsnooze: true })}>Unsnooze</Button>}
            </CardContent>
          </Card>

          <Button variant="outline" size="sm" className="text-destructive" onClick={() => {
            if (window.confirm(`Delete ${node.key}? This removes its history and every relation to it.`))
              run.mutate(async () => { await deleteNode(node.key); onDeleted() })
          }}>Delete node</Button>
        </div>
      </div>
    </div>
  )
}
