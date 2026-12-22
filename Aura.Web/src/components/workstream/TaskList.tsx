import { useState } from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AgentGroups } from '@/components/workstream/AgentGroups'
import { TaskTree } from '@/components/workstream/TaskTree'
import { useNow } from '@/lib/time'
import { agentGroups, type WorkModel } from '@/lib/workstream'

const GROUPING_KEY = 'aura.work.grouping'

/** The work items as a list, either by task or by agent. */
export function TaskList({ model, title }: { model: WorkModel; title?: React.ReactNode }) {
  const now = useNow()
  const [grouping, setGrouping] = useState(() => localStorage.getItem(GROUPING_KEY) ?? 'task')
  return (
    <Tabs value={grouping} onValueChange={(v) => { setGrouping(v); localStorage.setItem(GROUPING_KEY, v) }}>
      <div className="flex items-center justify-between gap-2 pb-2">
        <div className="text-sm font-semibold">{title}</div>
        <TabsList>
          <TabsTrigger value="task">By task</TabsTrigger>
          <TabsTrigger value="agent">Group by agent</TabsTrigger>
        </TabsList>
      </div>
      <TabsContent value="task"><TaskTree model={model} now={now} /></TabsContent>
      <TabsContent value="agent"><AgentGroups groups={agentGroups(model)} now={now} /></TabsContent>
    </Tabs>
  )
}
