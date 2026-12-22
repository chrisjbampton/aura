import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { getCounts, listNodes } from '../api/nodes'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { NodeRow } from '@/components/NodeBits'
import { isForUser } from '@/lib/attention'
import type { ListParams, NodeSummary } from '../types/nodes'

const STALE_SYNC_MS = 60 * 60_000

function Section({ title, params, link, keep }: {
  title: string
  params: ListParams
  link?: string
  /** Narrows what the server returned, where it cannot be asked for. */
  keep?: (node: NodeSummary) => boolean
}) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['overview', title],
    queryFn: () => listNodes(params),
    refetchInterval: 60_000,
  })
  const nodes = keep ? data?.nodes.filter(keep) : data?.nodes
  const count = keep ? nodes?.length : data?.count
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm">{title}{data ? ` (${count}${data.truncated ? '+' : ''})` : ''}</CardTitle>
        {link && <Link to={link} className="text-xs text-muted-foreground hover:underline">view all</Link>}
      </CardHeader>
      <CardContent>
        {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {error && <p className="text-sm text-destructive">{(error as Error).message}</p>}
        {nodes?.length === 0 && <p className="text-sm text-muted-foreground">Nothing here.</p>}
        {nodes?.map((n) => <NodeRow key={n.id} node={n} />)}
      </CardContent>
    </Card>
  )
}

export function Overview() {
  const { data: counts } = useQuery({ queryKey: ['counts'], queryFn: getCounts, refetchInterval: 60_000 })
  const types = Object.entries(counts?.byType ?? {})
  const closed = new Set((counts?.closedStatuses ?? []).map((s) => s.toLowerCase()))

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Overview</h1>

      <div className="flex flex-wrap gap-3">
        {types.map(([type, byStatus]) => {
          const open = Object.entries(byStatus).filter(([s]) => s !== 'total' && !closed.has(s.toLowerCase())).reduce((a, [, n]) => a + n, 0)
          return (
            <Link key={type} to={`/nodes?type=${encodeURIComponent(type)}`} className="rounded-md border border-border px-4 py-2 hover:bg-accent">
              <div className="text-xs text-muted-foreground">{type}</div>
              <div className="text-lg font-semibold">{open} <span className="text-xs font-normal text-muted-foreground">open / {byStatus.total}</span></div>
            </Link>
          )
        })}
        {types.length === 0 && <p className="text-sm text-muted-foreground">No nodes yet.</p>}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Escalated to you" params={{ status: 'Escalated', limit: 1000 }} keep={isForUser} />
        <Section title="Recently updated" params={{ sort: 'updated', limit: 12, includeClosed: true }} />
        <Section title="Needs sync" params={{ syncedBefore: new Date(Date.now() - STALE_SYNC_MS).toISOString(), limit: 15 }} />
        <Section title="Snoozed" params={{ snoozedOnly: true, limit: 15 }} link="/nodes?snoozed=1" />
      </div>
    </div>
  )
}
