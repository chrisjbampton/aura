import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { OrchestratorNotice } from '@/components/orchestrator/OrchestratorNotice'
import { OrgChart } from '@/components/orgchart/OrgChart'
import { ProposalsCard } from '@/components/proposals/ProposalsCard'
import { Card, CardContent } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { TeamCard } from '@/components/team/TeamCard'
import { UsageCard } from '@/components/usage/UsageCard'
import { ArtifactsCard } from '@/components/workstream/ArtifactsCard'
import { HideDoneToggle } from '@/components/workstream/HideDoneToggle'
import { TaskList } from '@/components/workstream/TaskList'
import { Upcoming } from '@/components/workstream/Upcoming'
import { WaitingBanner } from '@/components/workstream/WaitingBanner'
import { WorkHeader } from '@/components/workstream/WorkHeader'
import { useHideDone, withoutClosed } from '@/lib/hideDone'
import { heartbeat } from '@/lib/orchestrator'
import { useNow } from '@/lib/time'
import { useWorkModel } from '@/lib/useWorkModel'
import { waitingOnYou } from '@/lib/workstream'

function Run({ nodeKey }: { nodeKey: string }) {
  const { model, truncated, error } = useWorkModel(nodeKey)
  const [view, setView] = useState('chart')
  const [chartTools, setChartTools] = useState<HTMLDivElement | null>(null)
  const now = useNow()
  const [hideDone, setHideDone] = useHideDone()

  if (error) return <p className="text-sm text-destructive">{error.message}</p>
  if (!model) return <p className="text-sm text-muted-foreground">Loading…</p>
  const beat = heartbeat(model, now)
  const shown = hideDone ? withoutClosed(model) : model

  return (
    <div className="space-y-4">
      <Link to="/agentic" className="text-sm text-muted-foreground hover:underline">← Agentic work</Link>
      <WorkHeader model={model} />
      <OrchestratorNotice nodeKey={nodeKey} state={beat} now={now} />
      {truncated && <p className="text-sm text-destructive">Too many items to load them all: this view is incomplete.</p>}
      <WaitingBanner items={waitingOnYou(model)} />

      <ProposalsCard model={model} />

      <Card>
        <CardContent className="pt-4">
          <Tabs value={view} onValueChange={setView}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <TabsList>
                <TabsTrigger value="chart">Org chart</TabsTrigger>
                <TabsTrigger value="list">List</TabsTrigger>
              </TabsList>
              <div className="flex flex-wrap items-center gap-3">
                <HideDoneToggle checked={hideDone} onChange={setHideDone} hidden={model.items.length - shown.items.length} />
                {/* The chart puts its own buttons here while it is the one showing. */}
                {view === 'chart' && <div ref={setChartTools} />}
              </div>
            </div>
            {/* Kept mounted so that switching tabs does not lose which branches are open. */}
            <TabsContent value="chart" forceMount className="data-[state=inactive]:hidden"><OrgChart model={shown} stopped={beat.stopped} toolbarHost={chartTools} /></TabsContent>
            <TabsContent value="list"><TaskList model={shown} /></TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <TeamCard scope={model.root} />

      <UsageCard nodeKey={nodeKey} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Upcoming model={model} withProposed={false} />
        <ArtifactsCard model={model} />
      </div>
    </div>
  )
}

export function AgenticRun() {
  const { key = '' } = useParams()
  // Keyed so that open branches and zoom do not carry over from one run to another.
  return <Run key={key} nodeKey={key} />
}
