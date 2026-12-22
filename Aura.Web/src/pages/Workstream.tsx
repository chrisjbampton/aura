import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { getWorkTree, listVocab } from '../api/nodes'
import { ArtifactList } from '@/components/ArtifactList'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AgentGroups } from '@/components/workstream/AgentGroups'
import { TaskTree } from '@/components/workstream/TaskTree'
import { Upcoming } from '@/components/workstream/Upcoming'
import { WaitingBanner } from '@/components/workstream/WaitingBanner'
import { WorkHeader } from '@/components/workstream/WorkHeader'
import { AGENT_TYPE, isRunning, POLL_IDLE_MS, POLL_RUNNING_MS } from '@/lib/agents'
import { collectArtifacts } from '@/lib/artifacts'
import { useNow } from '@/lib/time'
import { agentGroups, buildModel, waitingOnYou } from '@/lib/workstream'
import type { TreeNode } from '../types/nodes'

const GROUPING_KEY = 'aura.work.grouping'

const anyRunning = (nodes: TreeNode[]): boolean =>
  nodes.some((n) => (n.type === AGENT_TYPE && isRunning(n)) || anyRunning(n.children ?? []))

export function Workstream() {
  const { key = '' } = useParams()
  const now = useNow()
  const [grouping, setGrouping] = useState(() => localStorage.getItem(GROUPING_KEY) ?? 'task')
  const { data: tree, isLoading, error } = useQuery({
    queryKey: ['worktree', key],
    queryFn: () => getWorkTree(key),
    staleTime: 0,
    refetchInterval: (query) => anyRunning(query.state.data?.children ?? []) ? POLL_RUNNING_MS : POLL_IDLE_MS,
  })
  const { data: vocab } = useQuery({ queryKey: ['vocab'], queryFn: listVocab, staleTime: 5 * 60_000 })

  if (error && !tree) return <p className="text-sm text-destructive">{(error as Error).message}</p>
  if (isLoading || !tree || !vocab) return <p className="text-sm text-muted-foreground">Loading…</p>

  const model = buildModel(tree, vocab.statuses.filter((s) => s.closed).map((s) => s.value))
  const artifacts = collectArtifacts([model.root, ...model.items.map((i) => i.node), ...model.agents.map((a) => a.node)])

  return (
    <div className="max-w-7xl space-y-4">
      <WorkHeader model={model} />
      {tree.truncated && <p className="text-sm text-destructive">Too many items to load them all: this view is incomplete.</p>}
      <WaitingBanner items={waitingOnYou(model)} />

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2 space-y-4">
          <Card>
            <Tabs value={grouping} onValueChange={(v) => { setGrouping(v); localStorage.setItem(GROUPING_KEY, v) }}>
              <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm">Tasks</CardTitle>
                <TabsList>
                  <TabsTrigger value="task">By task</TabsTrigger>
                  <TabsTrigger value="agent">Group by agent</TabsTrigger>
                </TabsList>
              </CardHeader>
              <CardContent>
                <TabsContent value="task"><TaskTree model={model} now={now} /></TabsContent>
                <TabsContent value="agent"><AgentGroups groups={agentGroups(model)} now={now} /></TabsContent>
              </CardContent>
            </Tabs>
          </Card>
        </div>

        <div className="space-y-4">
          <Upcoming model={model} />
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Artifacts ({artifacts.length})</CardTitle></CardHeader>
            <CardContent><ArtifactList artifacts={artifacts} showSources /></CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
