// Responsibility: the run page's Team card: the roles of the scope's team (agent, model, where they come from, the
// files they read) and the steps of each outline, from the team profile the orchestrator copied onto the scope.
import { useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { teamOf, type TeamFile } from '@/lib/team'
import type { TreeNode } from '@/types/nodes'

function Files({ files }: { files: TeamFile[] }) {
  const [open, setOpen] = useState(false)
  if (files.length === 0) return <span className="text-muted-foreground">none</span>
  return (
    <div>
      <button type="button" onClick={() => setOpen(!open)} className="inline-flex items-center gap-0.5 text-muted-foreground hover:underline">
        {open ? <ChevronDown size={12} /> : <ChevronRight size={12} />}{files.length} file{files.length === 1 ? '' : 's'}
      </button>
      {open && (
        <ol className="list-decimal pl-5">
          {files.map((f) => <li key={f.path}><span className="break-all font-mono">{f.path}</span>{f.what && <span className="text-muted-foreground"> ({f.what})</span>}</li>)}
        </ol>
      )}
    </div>
  )
}

export function TeamCard({ scope }: { scope: TreeNode }) {
  const team = teamOf(scope)
  if (!team) return null
  return (
    <Card>
      <CardContent className="space-y-4 pt-4">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h2 className="text-sm font-semibold">Team{team.project ? `: ${team.project}` : ''}</h2>
          <span className="text-xs text-muted-foreground">
            Read {team.resolvedAt ? new Date(team.resolvedAt).toLocaleString() : 'at an unknown time'}
            {team.commit && <> at commit <span className="font-mono">{team.commit.slice(0, 8)}</span></>}
            {team.pluginVersion && <> · plugin {team.pluginVersion}</>}
            {team.profileHash && <> · profile <span className="font-mono">{team.profileHash}</span></>}
          </span>
          {team.uncommittedChanges && <span className="text-xs font-medium text-amber-700 dark:text-amber-300">read with uncommitted changes to the profile or agents</span>}
        </div>
        <table className="w-full text-xs">
          <thead className="text-left text-muted-foreground">
            <tr><th className="py-1 pr-3 font-medium">Role</th><th className="pr-3 font-medium">Agent</th><th className="pr-3 font-medium">Model</th><th className="pr-3 font-medium">Instructions</th></tr>
          </thead>
          <tbody>
            {team.roles.map((r) => (
              <tr key={r.name} className="border-t border-border align-top">
                <td className="py-1 pr-3" title={r.description}>
                  <span className="font-medium">{r.name}</span>
                  {r.queue && <span className="text-muted-foreground"> · queue {r.queue}</span>}
                </td>
                <td className="pr-3"><span className="font-mono">{r.agent}</span>{r.source === 'project' && <span className="text-muted-foreground"> (project)</span>}</td>
                <td className="pr-3">{r.model ?? '-'}</td>
                <td className="pr-3"><Files files={r.files} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="space-y-2">
          {team.outlines.map((o) => (
            <div key={o.kind} className="text-xs">
              <div className="font-medium">{o.title} <span className="font-normal text-muted-foreground">({o.kind})</span></div>
              <ol className="mt-1 flex flex-wrap items-center gap-1">
                {o.steps.map((s, i) => (
                  <li key={s.id} className="flex items-center gap-1">
                    {i > 0 && <span className="text-muted-foreground">→</span>}
                    <span title={[s.brief, ...s.files.map((f) => f.path)].filter(Boolean).join('\n') || undefined}
                      className={`rounded border px-1.5 py-0.5 ${s.gate === 'person' ? 'border-orange-400' : s.gate ? 'border-dashed border-border' : 'border-border'}`}>
                      {s.title ?? s.id}
                      <span className="text-muted-foreground">{s.role ? ` · ${s.role}` : s.gate === 'person' ? ' · you' : ' · orchestrator'}{s.model ? ` (${s.model})` : ''}</span>
                      {(s.brief || s.files.length > 0) && <span className="text-muted-foreground"> *</span>}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
          <p className="text-xs text-muted-foreground">Orange: your gates. Dashed: test gates. * the project adds instructions to the step (hover to see them).</p>
        </div>
      </CardContent>
    </Card>
  )
}
