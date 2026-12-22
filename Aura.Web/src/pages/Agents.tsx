import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { listRunningAgents } from '../api/nodes'
import { NodeAnchor } from '@/components/NodeAnchor'
import { NodeLink, TypeBadge } from '@/components/NodeBits'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { AGENT_TYPE, isQuiet, POLL_IDLE_MS, POLL_RUNNING_MS, prop, QUIET_LABEL, runTime } from '@/lib/agents'
import { fmtDuration, useNow } from '@/lib/time'
import { cn } from '@/lib/utils'
import { hasWorkView, workViewHref } from '@/lib/work'
import type { AncestorRef, NodeFull } from '../types/nodes'

/** The (agentic) workstream or project an agent belongs under: the far end of its ancestor chain. */
const scopeOf = (agent: NodeFull): AncestorRef | undefined => agent.ancestors?.[agent.ancestors.length - 1]

function byScope(agents: NodeFull[]): { scope?: AncestorRef; agents: NodeFull[] }[] {
  const groups = new Map<string, { scope?: AncestorRef; agents: NodeFull[] }>()
  for (const agent of agents) {
    const scope = scopeOf(agent)
    const group = groups.get(scope?.key ?? '') ?? { scope, agents: [] }
    group.agents.push(agent)
    groups.set(scope?.key ?? '', group)
  }
  return [...groups.values()].sort((a, b) => (a.scope?.title ?? '~').localeCompare(b.scope?.title ?? '~'))
}

function AgentRow({ agent, now }: { agent: NodeFull; now: number }) {
  // A helper's parent is another agent, so its work item is the first ancestor that is not one.
  const item = agent.ancestors?.find((a) => a.type !== AGENT_TYPE)
  const comment = agent.authoredEvent
  const quiet = isQuiet(agent, now)
  return (
    <TableRow className={cn(quiet && 'bg-amber-100 hover:bg-amber-100 dark:bg-amber-950/50 dark:hover:bg-amber-950/50')}>
      <TableCell className="align-top">
        <NodeAnchor nodeKey={agent.key} className="font-medium hover:underline" title={agent.title}>{prop(agent, 'role') ?? agent.title}</NodeAnchor>
        <div className="font-mono text-xs text-muted-foreground">{agent.key}</div>
      </TableCell>
      <TableCell className="align-top whitespace-nowrap">{prop(agent, 'model') ?? '—'}</TableCell>
      <TableCell className="align-top">{item ? <NodeLink node={item} /> : <span className="text-muted-foreground">—</span>}</TableCell>
      <TableCell className="align-top whitespace-nowrap">{fmtDuration(runTime(agent, now) ?? 0)}</TableCell>
      <TableCell className="align-top w-2/5">
        {comment
          ? <>
              <div className="line-clamp-2" title={comment.text}>{comment.text}</div>
              <div className="text-xs text-muted-foreground">{fmtDuration(now - Date.parse(comment.at))} ago</div>
            </>
          : <span className="text-muted-foreground">No comment yet</span>}
        {quiet && <div className="text-xs font-medium text-amber-800 dark:text-amber-300">{QUIET_LABEL}</div>}
      </TableCell>
    </TableRow>
  )
}

export function Agents() {
  const now = useNow()
  const { data, isLoading, error } = useQuery({
    queryKey: ['agents'],
    queryFn: listRunningAgents,
    staleTime: 0,
    refetchInterval: (query) => query.state.data?.count ? POLL_RUNNING_MS : POLL_IDLE_MS,
  })

  return (
    <div className="max-w-7xl space-y-4">
      <h1 className="text-xl font-semibold">Agents{data ? ` (${data.count}${data.truncated ? '+' : ''} running)` : ''}</h1>
      {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {error && <p className="text-sm text-destructive">{(error as Error).message}</p>}
      {data?.count === 0 && <p className="text-sm text-muted-foreground">No agents are running.</p>}
      {byScope(data?.nodes ?? []).map(({ scope, agents }) => (
        <Card key={scope?.key ?? ''}>
          <CardHeader className="flex-row items-center gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm">
              {!scope ? 'Not under any work item'
                : hasWorkView(scope.type)
                  ? <Link to={workViewHref(scope)} className="hover:underline">{scope.title}</Link>
                  : <NodeAnchor nodeKey={scope.key} className="hover:underline">{scope.title}</NodeAnchor>}
            </CardTitle>
            {scope && <TypeBadge type={scope.type} />}
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Role</TableHead><TableHead>Model</TableHead><TableHead>Work item</TableHead>
                  <TableHead>Running</TableHead><TableHead>Latest comment</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>{agents.map((a) => <AgentRow key={a.key} agent={a} now={now} />)}</TableBody>
            </Table>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
