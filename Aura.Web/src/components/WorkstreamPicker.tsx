import { useMatch, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { listNodes } from '@/api/nodes'
import { workHref } from '@/lib/work'

/** Jumps to the work view of an active workstream. */
export function WorkstreamPicker() {
  const nav = useNavigate()
  const current = useMatch('/work/:key')?.params.key ?? ''
  const { data } = useQuery({
    queryKey: ['workstreams'],
    queryFn: () => listNodes({ type: 'workstream', excludeStatus: 'Parked', sort: 'updated' }),
    refetchInterval: 60_000,
  })
  const streams = data?.nodes ?? []
  const value = streams.find((s) => s.key.toLowerCase() === current.toLowerCase())?.key ?? ''

  return (
    <label className="block px-3 py-2 text-xs text-muted-foreground">
      Workstream view
      <select
        value={value}
        onChange={(e) => { if (e.target.value) nav(workHref(e.target.value)) }}
        className="mt-1 flex h-8 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground"
      >
        <option value="">{streams.length ? 'Choose…' : 'None active'}</option>
        {streams.map((s) => <option key={s.key} value={s.key}>{s.title}</option>)}
      </select>
    </label>
  )
}
