import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createNode, getCounts, listNodes, listVocab } from '../api/nodes'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Combobox } from '@/components/ui/combobox'
import { StatusBadge, TypeBadge, Warnings } from '@/components/NodeBits'
import { useNodeContextMenu } from '@/components/NodeContextMenu'
import { NodeAnchor } from '@/components/NodeAnchor'
import { useNodeModal } from '@/lib/nodeModal'
import { fmtDate } from '@/lib/utils'

export function NodeList() {
  const [params, setParams] = useSearchParams()
  const { open: openNode } = useNodeModal()
  const qc = useQueryClient()
  const ctx = useNodeContextMenu()
  const type = params.get('type') ?? ''
  const status = params.get('status') ?? ''
  const q = params.get('q') ?? ''
  const includeClosed = params.get('closed') === '1'
  const includeSnoozed = params.get('snoozed') === '1'

  const set = (k: string, v: string) => {
    const next = new URLSearchParams(params)
    if (v) next.set(k, v); else next.delete(k)
    setParams(next, { replace: true })
  }

  const { data: counts } = useQuery({ queryKey: ['counts'], queryFn: getCounts })
  const { data: vocab } = useQuery({ queryKey: ['vocab'], queryFn: listVocab, staleTime: 5 * 60_000 })
  const { data, isLoading, error } = useQuery({
    queryKey: ['nodes', type, status, q, includeClosed, includeSnoozed],
    queryFn: () => listNodes({
      type: type || undefined, status: status || undefined, q: q || undefined,
      includeClosed: includeClosed || undefined, includeSnoozed: includeSnoozed || undefined, limit: 500,
    }),
    refetchInterval: 60_000,
  })

  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ type: 'task', title: '', status: 'Pending' })
  const [warnings, setWarnings] = useState<string[]>()
  const create = useMutation({
    mutationFn: () => createNode({ type: form.type.trim(), title: form.title.trim(), status: form.status.trim() || undefined }),
    onSuccess: (r) => {
      qc.invalidateQueries()
      if (r.warnings?.length) setWarnings(r.warnings)
      else openNode(r.key)
    },
  })

  const types = Object.keys(counts?.byType ?? {})

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Nodes</h1>
        <Button size="sm" onClick={() => setAdding(!adding)}>{adding ? 'Cancel' : 'New node'}</Button>
      </div>

      {adding && (
        <form className="flex gap-2 items-end rounded-md border border-border p-3" onSubmit={(e) => { e.preventDefault(); if (form.title.trim() && form.type.trim()) create.mutate() }}>
          <label className="text-xs text-muted-foreground">Type
            <Combobox value={form.type} onChange={(v) => setForm({ ...form, type: v })} options={(vocab?.types ?? []).map((t) => t.value)} className="w-36" />
          </label>
          <label className="text-xs text-muted-foreground flex-1">Title
            <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} autoFocus />
          </label>
          <label className="text-xs text-muted-foreground">Status
            <Combobox value={form.status} onChange={(v) => setForm({ ...form, status: v })} className="w-36"
              options={(vocab?.statuses ?? []).filter((s) => !s.appliesTo || s.appliesTo === form.type).map((s) => s.value)} />
          </label>
          <Button type="submit" disabled={create.isPending}>Create</Button>
        </form>
      )}
      <Warnings items={warnings} />
      {create.error && <p className="text-sm text-destructive">{(create.error as Error).message}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <select value={type} onChange={(e) => set('type', e.target.value)} className="h-9 rounded-md border border-input bg-transparent px-3 text-sm">
          <option value="">All types</option>{types.map((t) => <option key={t} value={t}>{t} ({counts!.byType[t].total})</option>)}
        </select>
        <Input value={status} onChange={(e) => set('status', e.target.value)} placeholder="Status (comma-separated)" className="w-52" />
        <Input value={q} onChange={(e) => set('q', e.target.value)} placeholder="Search title, key, body…" className="w-64" />
        <label className="text-sm flex items-center gap-1"><input type="checkbox" checked={includeClosed} onChange={(e) => set('closed', e.target.checked ? '1' : '')} />closed</label>
        <label className="text-sm flex items-center gap-1"><input type="checkbox" checked={includeSnoozed} onChange={(e) => set('snoozed', e.target.checked ? '1' : '')} />snoozed</label>
      </div>

      {ctx.error && <p className="text-sm text-destructive">{ctx.error.message}</p>}
      {ctx.menu}
      {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {error && <p className="text-sm text-destructive">{(error as Error).message}</p>}
      {data && (
        <div className="rounded-md border border-border">
          {data.nodes.length === 0 && <p className="p-4 text-sm text-muted-foreground">Nothing matches.</p>}
          {data.nodes.map((n) => (
            <div key={n.id} onContextMenu={ctx.onContextMenu(n)} className="flex items-center gap-3 px-3 py-2 border-b border-border last:border-0 text-sm">
              <span className="w-6 text-xs text-muted-foreground">{n.priority ? `P${n.priority}` : ''}</span>
              <TypeBadge type={n.type} />
              <NodeAnchor nodeKey={n.key} className="flex-1 min-w-0 truncate hover:underline">
                <span className="font-mono text-xs text-muted-foreground mr-2">{n.key}</span>{n.title}
              </NodeAnchor>
              {n.snoozed && <span className="text-xs text-purple-700 dark:text-purple-300">snoozed</span>}
              {n.tags && <span className="text-xs text-muted-foreground hidden md:inline">{n.tags}</span>}
              <StatusBadge status={n.status} />
              <span className="text-xs text-muted-foreground w-24 text-right">{fmtDate(n.updatedAt)}</span>
            </div>
          ))}
          {data.truncated && <p className="p-2 text-xs text-muted-foreground">Showing the first {data.count} — narrow the filter.</p>}
        </div>
      )}
    </div>
  )
}
