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
import { AGENT_TYPE, hasRunningAgent, POLL_IDLE_MS, POLL_RUNNING_MS } from '@/lib/agents'
import { AnswerControls } from '@/components/answer/AnswerControls'
import { AuthoredCommentsCard } from '@/components/node/AuthoredCommentsCard'
import { ContextCard } from '@/components/node/ContextCard'
import { answerKind, question } from '@/lib/attention'
import { CONTEXT_PROPERTY, INPUT_RELATION, ownContext, withoutContext } from '@/lib/context'
import { collectArtifacts } from '@/lib/artifacts'
import { useDraft } from '@/lib/useDraft'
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

const pollMsFor = (d?: Detail) => d && hasRunningAgent(d.node, d.edges.in) ? POLL_RUNNING_MS : POLL_IDLE_MS

/** Everything about one node, editable. Shown as a page and in the node modal. */
export function NodeDetailView({ nodeKey: key, onDeleted }: { nodeKey: string; onDeleted: () => void }) {
  const qc = useQueryClient()
  const { data, isLoading, error: loadError } = useQuery({
    queryKey: ['node', key],
    queryFn: () => getNode(key),
    refetchInterval: (query) => pollMsFor(query.state.data),
  })
  const { data: vocab } = useQuery({ queryKey: ['vocab'], queryFn: listVocab, staleTime: 5 * 60_000 })
  const [warnings, setWarnings] = useState<string[]>()
  const [error, setError] = useState<string>()

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>
  // A failed refresh keeps what is on screen, so that edits in progress survive it.
  if (!data) return <p className="text-sm text-destructive">{(loadError as Error | null)?.message ?? 'Not found'}</p>
  return <Editor key={data.node.key} data={data} vocab={vocab} onChanged={() => qc.invalidateQueries()} onDeleted={onDeleted}
    warnings={warnings} setWarnings={setWarnings} error={error ?? (loadError as Error | null)?.message} setError={setError} />
}

function Editor({ data, vocab, onChanged, onDeleted, warnings, setWarnings, error, setError }: {
  data: Detail
  vocab?: Awaited<ReturnType<typeof listVocab>>
  onChanged: () => Promise<void>
  onDeleted: () => void
  warnings?: string[]
  setWarnings: (w?: string[]) => void
  error?: string
  setError: (e?: string) => void
}) {
  const { node, edges, events } = data
  const title = useDraft(node.title)
  const status = useDraft(node.status ?? '')
  const priority = useDraft(String(node.priority ?? 0))
  const tags = useDraft(node.tags ?? '')
  const body = useDraft(node.body ?? '')
  const [editBody, setEditBody] = useState(false)
  const props = useDraft(JSON.stringify(withoutContext(node.properties), null, 2))
  const context = useDraft(ownContext(node))
  const pollMs = pollMsFor(data)
  const [propsError, setPropsError] = useState<string>()
  const [note, setNote] = useState('')
  const [relType, setRelType] = useState('')
  const [relTarget, setRelTarget] = useState('')
  const [link, setLink] = useState({ type: 'pr', title: '', url: '' })

  const run = useMutation({
    mutationFn: (fn: () => Promise<{ warnings?: string[] } | void>) => fn(),
    onSuccess: (res) => { setWarnings(res?.warnings); setError(undefined); onChanged() },
    onError: (e: Error & { conflict?: boolean }) => {
      setError(e.conflict ? 'This node changed just as you saved (an agent may have edited it). Your edit is still here: save again to apply it.' : e.message)
      if (e.conflict) onChanged()
    },
  })

  const donePrompt = useDonePrompt()
  /** `settle` hands the saved fields back to the server, once it has been read again. */
  const update = (change: UpdateBody, settle?: () => void) => run.mutate(
    async () => {
      const result = await updateNode(node.key, { ...change, expectedVersion: node.version })
      if (settle) { await onChanged(); settle() }
      return result
    },
    { onSuccess: () => donePrompt.offer(node.key, change.status) },
  )

  const statuses = (vocab?.statuses ?? []).filter((s) => !s.appliesTo || s.appliesTo === node.type)
  const parentEdge = edges.out.find((e) => e.type === 'parent')

  const details = [title, status, priority, tags]
  const closedStatus = (s?: string) => vocab?.statuses.some((v) => v.closed && v.value.toLowerCase() === s?.toLowerCase()) ?? false
  // Only its own dependencies are known here; the work views also count those inherited from above.
  const asked = vocab && answerKind(node, {
    closed: closedStatus(node.status),
    blocked: edges.out.some((e) => e.type === 'blocked-by' && !closedStatus(e.status)),
  })

  const detailsDirty = details.some((d) => d.dirty)
  const overtaken = Object.entries({ title, status, priority, tags, body, context, properties: props })
    .filter(([, d]) => d.overtaken).map(([name]) => name)

  const saveDetails = () => {
    const b: UpdateBody = {}
    if (title.dirty) b.title = title.value
    if (status.dirty) b.status = status.value
    if (priority.dirty) b.priority = Number(priority.value)
    if (tags.dirty) b.tags = tags.value
    if (!detailsDirty) return
    const sent = details.map((d) => d.value)
    update(b, () => details.forEach((d, n) => d.saved(sent[n])))
  }

  const saveBody = () => update({ body: body.value }, () => { body.saved(body.value); setEditBody(false) })

  const saveContext = (done: () => void) => update(
    { properties: { [CONTEXT_PROPERTY]: context.value.trim() ? context.value : null } },
    () => { context.saved(context.value); done() },
  )

  const saveProps = () => {
    let parsed: unknown
    try { parsed = JSON.parse(props.value || '{}') } catch (e) { setPropsError((e as Error).message); return }
    if (!isObj(parsed)) { setPropsError('Must be a JSON object'); return }
    const base = JSON.parse(props.base) as Record<string, unknown>
    if (CONTEXT_PROPERTY in parsed && !(CONTEXT_PROPERTY in base)) { setPropsError('Edit the context in the Context card'); return }
    setPropsError(undefined)
    // Against what the user started from, so that properties added meanwhile are not removed.
    const patch = diffProps(base, parsed)
    if (Object.keys(patch).length) update({ properties: patch }, () => props.saved(props.value))
    else props.discard()
  }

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
      {asked && (
        <div className="space-y-2 rounded-md border border-orange-300 bg-orange-50 p-3 dark:border-orange-800 dark:bg-orange-950/40">
          <div className="text-sm font-semibold text-orange-900 dark:text-orange-300">Waiting on you</div>
          <p className="text-sm">{question(node) ?? (asked === 'gate' ? 'This gate needs your decision.' : 'This is waiting for your answer.')}</p>
          <div className="max-w-2xl"><AnswerControls node={node} kind={asked} /></div>
        </div>
      )}
      {overtaken.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-400 bg-amber-50 p-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
          Changed elsewhere while you were editing: {overtaken.join(', ')}. Saving replaces it.
          <Button size="sm" variant="outline" className="ml-auto" onClick={() => [...details, body, context, props].forEach((d) => d.discard())}>Discard my edits</Button>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardContent className="pt-6 space-y-3">
              <Input value={title.value} onChange={(e) => title.set(e.target.value)} className="text-lg font-semibold" />
              <div className="grid grid-cols-3 gap-3">
                <label className="text-xs text-muted-foreground space-y-1 block">Status
                  <Combobox value={status.value} onChange={status.set} options={statuses.map((s) => s.value)} placeholder="free text" />
                </label>
                <label className="text-xs text-muted-foreground space-y-1 block">Priority
                  <select value={priority.value} onChange={(e) => priority.set(e.target.value)} className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm">
                    <option value="0">—</option>{[1, 2, 3, 4].map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </label>
                <label className="text-xs text-muted-foreground space-y-1 block">Tags
                  <Input value={tags.value} onChange={(e) => tags.set(e.target.value)} placeholder="a,b,c" />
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
                    <Button size="sm" variant="ghost" onClick={() => { body.discard(); setEditBody(false) }}>Cancel</Button>
                    <Button size="sm" disabled={run.isPending} onClick={saveBody}>Save</Button>
                  </div>
                : <Button size="sm" variant="ghost" onClick={() => setEditBody(true)}>Edit</Button>}
            </CardHeader>
            <CardContent>
              {editBody
                ? <Textarea value={body.value} onChange={(e) => body.set(e.target.value)} rows={10} className="font-mono text-xs" />
                : node.body ? <Markdown>{node.body}</Markdown> : <p className="text-sm text-muted-foreground">No body.</p>}
            </CardContent>
          </Card>

          <ContextCard
            nodeKey={node.key} draft={context} saving={run.isPending} onSave={saveContext} pollMs={pollMs}
            inputs={edges.out.filter((e) => e.type === INPUT_RELATION)}
            onAddInput={(target) => run.mutate(() => addEdge(node.key, INPUT_RELATION, target))}
            onRemoveInput={(target) => run.mutate(() => removeEdge(node.key, INPUT_RELATION, target))}
          />

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm">Properties (JSON)</CardTitle>
              <Button size="sm" variant="ghost" disabled={run.isPending} onClick={saveProps}>Save</Button>
            </CardHeader>
            <CardContent className="space-y-1">
              <Textarea value={props.value} onChange={(e) => props.set(e.target.value)} rows={Math.min(14, Math.max(4, props.value.split('\n').length))} className="font-mono text-xs" />
              {propsError && <div className="text-xs text-destructive">{propsError}</div>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Artifacts</CardTitle></CardHeader>
            <CardContent><ArtifactList artifacts={collectArtifacts([{ key: node.key, edges }])} /></CardContent>
          </Card>

          {node.type === AGENT_TYPE && <AuthoredCommentsCard nodeKey={node.key} pollMs={pollMs} />}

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
