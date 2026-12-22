import { useParams } from 'react-router-dom'
import { Card, CardContent } from '@/components/ui/card'
import { ArtifactsCard } from '@/components/workstream/ArtifactsCard'
import { TaskList } from '@/components/workstream/TaskList'
import { Upcoming } from '@/components/workstream/Upcoming'
import { WaitingBanner } from '@/components/workstream/WaitingBanner'
import { WorkHeader } from '@/components/workstream/WorkHeader'
import { useWorkModel } from '@/lib/useWorkModel'
import { waitingOnYou } from '@/lib/workstream'

export function Workstream() {
  const { key = '' } = useParams()
  const { model, truncated, error } = useWorkModel(key)

  if (error) return <p className="text-sm text-destructive">{error.message}</p>
  if (!model) return <p className="text-sm text-muted-foreground">Loading…</p>

  return (
    <div className="max-w-7xl space-y-4">
      <WorkHeader model={model} />
      {truncated && <p className="text-sm text-destructive">Too many items to load them all: this view is incomplete.</p>}
      <WaitingBanner items={waitingOnYou(model)} />

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <Card>
            <CardContent className="pt-4"><TaskList model={model} title="Tasks" /></CardContent>
          </Card>
        </div>
        <div className="space-y-4">
          <Upcoming model={model} />
          <ArtifactsCard model={model} />
        </div>
      </div>
    </div>
  )
}
