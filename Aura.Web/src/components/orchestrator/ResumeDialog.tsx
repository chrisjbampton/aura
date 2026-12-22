import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { resumeOrchestrator } from '@/api/nodes'
import { CopyBlock } from '@/components/orchestrator/CopyBlock'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'

function ResumeBody({ nodeKey }: { nodeKey: string }) {
  const { data, error } = useQuery({ queryKey: ['resume', nodeKey], queryFn: () => resumeOrchestrator(nodeKey, true), staleTime: 0 })
  const launch = useMutation({ mutationFn: () => resumeOrchestrator(nodeKey, false) })

  return (
    <div className="min-w-0 space-y-4">
      {!data && !error && <p className="text-sm text-muted-foreground">Loading…</p>}
      {error && <p className="text-sm text-destructive">{(error as Error).message}</p>}
      {data?.problems.length ? (
        <div className="rounded-md border border-amber-400 bg-amber-50 p-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
          The session cannot be resumed from here:
          <ul className="list-disc pl-5">{data.problems.map((p) => <li key={p.field}>{p.message}</li>)}</ul>
        </div>
      ) : null}
      {data?.command && (
        <div className="space-y-2">
          {data.canLaunch && (
            <Button disabled={launch.isPending} onClick={() => launch.mutate()}>Resume in a terminal</Button>
          )}
          {launch.isSuccess && <p className="text-sm text-muted-foreground">A terminal window was opened on the machine running Aura.</p>}
          {launch.error && <p className="text-sm text-destructive">{(launch.error as Error).message}</p>}
          <p className="text-xs text-muted-foreground">{data.canLaunch ? 'Or run' : 'Run'} this in {data.shell === 'powershell' ? 'PowerShell' : 'a shell'}:</p>
          <CopyBlock text={data.command} label="the resume command" />
        </div>
      )}
      <div className="space-y-2">
        <p className="text-xs text-muted-foreground">Or start a fresh session in {data?.repo ?? "the project's folder"} and run this:</p>
        <CopyBlock text={data?.workItem ?? `/aura:workitem ${nodeKey}`} label="the workitem command" />
      </div>
    </div>
  )
}

export function ResumeDialog({ nodeKey }: { nodeKey: string }) {
  const [open, setOpen] = useState(false)
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" variant="outline">Resume</Button></DialogTrigger>
      <DialogContent className="max-w-2xl">
        <DialogTitle>Resume the orchestrator</DialogTitle>
        <DialogDescription>Carry on {nodeKey} in its earlier session, or in a new one.</DialogDescription>
        {/* Mounted only while open, so the command is read afresh each time. */}
        {open && <ResumeBody nodeKey={nodeKey} />}
      </DialogContent>
    </Dialog>
  )
}
