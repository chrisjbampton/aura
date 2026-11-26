import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { defineValue, listVocab, removeValue } from '../api/nodes'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export function VocabPage() {
  const qc = useQueryClient()
  const { data, isLoading, error } = useQuery({ queryKey: ['vocab'], queryFn: listVocab })
  const [form, setForm] = useState({ kind: 'status', value: '', appliesTo: '', closed: false })

  const refresh = () => qc.invalidateQueries({ queryKey: ['vocab'] })
  const add = useMutation({
    mutationFn: () => defineValue({
      kind: form.kind, value: form.value.trim(),
      appliesTo: form.kind === 'status' && form.appliesTo.trim() ? form.appliesTo.trim() : undefined,
      closed: form.kind === 'status' ? form.closed : undefined,
    }),
    onSuccess: () => { setForm({ ...form, value: '' }); refresh() },
  })
  const remove = useMutation({
    mutationFn: (v: { kind: string; value: string; appliesTo?: string }) => removeValue(v.kind, v.value, v.appliesTo),
    onSuccess: refresh,
  })

  const chip = (label: string, onRemove: () => void, extra?: string) => (
    <span key={label + (extra ?? '')} className="inline-flex items-center gap-1 rounded border border-border px-2 py-0.5 text-sm">
      {label}{extra && <span className="text-xs text-muted-foreground">{extra}</span>}
      <button className="text-xs text-muted-foreground hover:text-destructive" onClick={onRemove} title="Remove">×</button>
    </span>
  )

  return (
    <div className="space-y-4 max-w-4xl">
      <h1 className="text-xl font-semibold">Vocabulary</h1>
      <p className="text-sm text-muted-foreground">Advisory only: a value that isn't listed is still saved, with a warning. Closed statuses are hidden from lists by default.</p>
      {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {error && <p className="text-sm text-destructive">{(error as Error).message}</p>}

      <form className="flex flex-wrap items-end gap-2 rounded-md border border-border p-3" onSubmit={(e) => { e.preventDefault(); if (form.value.trim()) add.mutate() }}>
        <label className="text-xs text-muted-foreground">Kind
          <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })} className="flex h-9 rounded-md border border-input bg-transparent px-3 text-sm">
            <option value="type">type</option><option value="status">status</option><option value="relation">relation</option>
          </select>
        </label>
        <label className="text-xs text-muted-foreground">Value<Input value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} /></label>
        {form.kind === 'status' && <>
          <label className="text-xs text-muted-foreground">Only for type (optional)<Input value={form.appliesTo} onChange={(e) => setForm({ ...form, appliesTo: e.target.value })} className="w-40" /></label>
          <label className="text-sm flex items-center gap-1 pb-2"><input type="checkbox" checked={form.closed} onChange={(e) => setForm({ ...form, closed: e.target.checked })} />closed</label>
        </>}
        <Button type="submit" disabled={add.isPending}>Add</Button>
      </form>
      {(add.error || remove.error) && <p className="text-sm text-destructive">{((add.error ?? remove.error) as Error).message}</p>}

      {data && <>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Types</CardTitle></CardHeader>
          <CardContent className="flex flex-wrap gap-2">{data.types.map((t) => chip(t.value, () => remove.mutate({ kind: 'type', value: t.value })))}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Statuses</CardTitle></CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {data.statuses.map((s) => chip(s.value, () => remove.mutate({ kind: 'status', value: s.value, appliesTo: s.appliesTo }),
              [s.appliesTo ? `(${s.appliesTo})` : '', s.closed ? 'closed' : ''].filter(Boolean).join(' ') || undefined))}
          </CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Relation types</CardTitle></CardHeader>
          <CardContent className="flex flex-wrap gap-2">{data.relations.map((r) => chip(r.value, () => remove.mutate({ kind: 'relation', value: r.value })))}</CardContent></Card>
      </>}
    </div>
  )
}
