import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { listNodes, listVocab } from '../api/nodes'
import { StatusBadge } from '@/components/NodeBits'
import { OrchestratorNotice } from '@/components/orchestrator/OrchestratorNotice'
import { Card, CardContent } from '@/components/ui/card'
import { ProgressBar } from '@/components/workstream/ProgressBar'
import { isQuiet, isRunning, POLL_IDLE_MS, POLL_RUNNING_MS, prop } from '@/lib/agents'
import { heartbeat } from '@/lib/orchestrator'
import { useRunningAgents } from '@/lib/useRunningAgents'
import { useNow } from '@/lib/time'
import { useWorkModel } from '@/lib/useWorkModel'
import { AGENTIC_TYPE, agenticHref } from '@/lib/work'
import { waitingOnYou } from '@/lib/workstream'
import type { NodeFull } from '../types/nodes'

function RunCard({ node }: { node: NodeFull }) {
  const now = useNow()
  const { model, error } = useWorkModel(node.key)
  const running = model?.agents.filter((a) => isRunning(a.node)) ?? []
  const quiet = running.filter((a) => isQuiet(a.node, now)).length
  const waiting = model ? waitingOnYou(model).length : 0
  const beat = model && heartbeat(model, now)

  return (
    <Card className="flex h-full flex-col">
      <Link to={agenticHref(node.key)} className="block flex-1 rounded-xl hover:bg-accent/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
        <CardContent className="space-y-3 pt-4">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold">{node.title}</div>
              <div className="truncate text-xs text-muted-foreground">
                <span className="font-mono">{node.key}</span> · {prop(node, 'orchestrator') ?? 'no orchestrator recorded'}
              </div>
            </div>
            <StatusBadge status={node.status} />
          </div>
          {model ? <ProgressBar model={model} compact /> : <p className="text-xs text-muted-foreground">{error?.message ?? 'Loading…'}</p>}
          {model && (
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
              <span>{running.length} {running.length === 1 ? 'agent' : 'agents'} running</span>
              {quiet > 0 && <span className="font-medium text-amber-700 dark:text-amber-300">{quiet} quiet</span>}
              <span className={waiting ? 'font-medium text-orange-700 dark:text-orange-300' : 'text-muted-foreground'}>
                {waiting} waiting on you
              </span>
            </div>
          )}
        </CardContent>
      </Link>
      {beat?.stopped && <div className="px-6 pb-4"><OrchestratorNotice nodeKey={node.key} state={beat} now={now} /></div>}
    </Card>
  )
}

const Cards = ({ nodes }: { nodes: NodeFull[] }) => (
  <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{nodes.map((n) => <RunCard key={n.key} node={n} />)}</div>
)

export function AgenticList() {
  const { data: agents } = useRunningAgents()
  const { data, isLoading, error } = useQuery({
    queryKey: ['agentic'],
    queryFn: () => listNodes({ type: AGENTIC_TYPE, full: true, includeClosed: true, sort: 'updated' }),
    staleTime: 0,
    refetchInterval: (query) => {
      const listed = new Set(query.state.data?.nodes.map((n) => n.key))
      const busy = agents?.nodes.some((a) => a.ancestors?.some((s) => listed.has(s.key)))
      return busy ? POLL_RUNNING_MS : POLL_IDLE_MS
    },
  })
  const { data: vocab } = useQuery({ queryKey: ['vocab'], queryFn: listVocab, staleTime: 5 * 60_000 })
  const [finishedOpen, setFinishedOpen] = useState(false)
  const closed = new Set(vocab?.statuses.filter((s) => s.closed).map((s) => s.value.toLowerCase()))
  const nodes = vocab ? (data?.nodes ?? []) as NodeFull[] : []
  const open = nodes.filter((n) => !closed.has((n.status ?? '').toLowerCase()))
  const finished = nodes.filter((n) => closed.has((n.status ?? '').toLowerCase()))

  return (
    <div className="max-w-7xl space-y-4">
      <h1 className="text-xl font-semibold">Agentic work</h1>
      {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {error && <p className="text-sm text-destructive">{(error as Error).message}</p>}
      {data && vocab && open.length === 0 && (
        <p className="text-sm text-muted-foreground">Nothing is in progress. A node of type {AGENTIC_TYPE} appears here.</p>
      )}
      <Cards nodes={open} />
      {finished.length > 0 && (
        <div className="space-y-3">
          <button type="button" className="text-sm font-medium text-muted-foreground hover:text-foreground"
            aria-expanded={finishedOpen} onClick={() => setFinishedOpen(!finishedOpen)}>
            {finishedOpen ? '▾' : '▸'} Finished ({finished.length})
          </button>
          {/* Only loaded once asked for: each card reads its whole tree. */}
          {finishedOpen && <Cards nodes={finished} />}
        </div>
      )}
    </div>
  )
}
