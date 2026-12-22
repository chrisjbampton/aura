import { ResumeDialog } from '@/components/orchestrator/ResumeDialog'
import type { Heartbeat } from '@/lib/orchestrator'
import { fmtDuration } from '@/lib/time'
import { cn } from '@/lib/utils'

/** Says that nothing is orchestrating a scope, and offers to start it again. */
export function OrchestratorNotice({ nodeKey, state, now }: { nodeKey: string; state: Heartbeat; now: number }) {
  if (!state.stopped) return null
  const { seenAt, unread } = state
  return (
    <div className={cn('flex flex-wrap items-center gap-2 rounded-md border p-2 text-sm text-amber-900 dark:text-amber-200',
      unread ? 'border-2 border-amber-500 bg-amber-100 dark:bg-amber-900/50' : 'border-amber-300 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30')}>
      <div className="min-w-0 flex-1">
        <span className="font-medium">Orchestrator not running</span>
        <span className="text-xs"> · {seenAt === undefined ? 'never heard from' : `last heard ${fmtDuration(now - seenAt)} ago`}</span>
        {unread > 0 && <div className="font-semibold">{unread} {unread === 1 ? 'answer' : 'answers'} waiting to be picked up</div>}
      </div>
      <ResumeDialog nodeKey={nodeKey} />
    </div>
  )
}
