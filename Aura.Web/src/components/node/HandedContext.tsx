// Responsibility: the node modal's "Context handed to the agent": what an agent of a chosen role gets on this node:
// its instruction files and the step's brief (from the scope's team profile), the guidance of every level, and inputs.
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { getContext } from '@/api/nodes'
import { Markdown } from '@/components/Markdown'
import { NodeAnchor } from '@/components/NodeAnchor'
import { InputList } from '@/components/node/InputList'
import { LONG_CONTEXT_CHARS } from '@/lib/context'
import type { EffectiveContext } from '@/types/nodes'

/** What an agent working this node is handed: the saved context of everything above it, then its own, and the inputs. */
export function HandedContext({ nodeKey, pollMs }: { nodeKey: string; pollMs: number }) {
  const [open, setOpen] = useState(false)
  // Empty: the role of the node's step, as an agent that names no role gets.
  const [role, setRole] = useState('')
  const { data, error } = useQuery({
    queryKey: ['context', nodeKey, role],
    queryFn: () => getContext(nodeKey, role || undefined),
    refetchInterval: pollMs,
  })

  return (
    <div className="space-y-2 border-t border-border pt-3">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center gap-1 text-left text-sm font-medium">
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        Context handed to the agent
        {data && <span className="ml-auto text-xs font-normal text-muted-foreground">{data.totalChars.toLocaleString()} characters</span>}
      </button>
      {data && data.totalChars > LONG_CONTEXT_CHARS && (
        <p className="text-xs font-medium text-amber-700 dark:text-amber-300">Long context: consider pointing to documents instead.</p>
      )}
      {error && <p className="text-xs text-destructive">{(error as Error).message}</p>}
      {open && data && data.roles.length > 0 && <RolePicker data={data} role={role} onChange={setRole} />}
      {open && data && <Instructions data={data} />}
      {open && data?.preamble && <p className="text-xs text-muted-foreground">{data.preamble}</p>}
      {open && data && (data.sections.length === 0
        ? <p className="text-sm text-muted-foreground">No context is set on this node or anything above it{data.role ? ` for the ${data.role}` : ''}.</p>
        : data.sections.map((s) => (
          <section key={`${s.key}-${s.role ?? ''}`} className="rounded-md border border-border p-3">
            <h3 className="mb-2 text-xs font-medium text-muted-foreground">
              {s.role ? `Context for the ${s.role} from ` : 'Context from '}{s.type}{' '}
              <NodeAnchor nodeKey={s.key} className="hover:underline"><span className="font-mono">{s.key}</span>: {s.title}</NodeAnchor>
              {s.key === data.key && ' (this node)'}
            </h3>
            <Markdown linkNodeKeys>{s.context}</Markdown>
          </section>
        )))}
      {open && data && <InputList inputs={data.inputs} nodeKey={data.key} />}
    </div>
  )
}

function RolePicker({ data, role, onChange }: { data: EffectiveContext; role: string; onChange: (role: string) => void }) {
  return (
    <label className="flex items-center gap-2 text-xs text-muted-foreground">
      As handed to the
      <select value={role} onChange={(e) => onChange(e.target.value)}
        className="rounded-md border border-input bg-background px-2 py-1 text-xs text-foreground">
        <option value="">{data.step ? `step's role${!role && data.role ? ` (${data.role})` : ''}` : 'no role'}</option>
        {data.roles.map((r) => <option key={r} value={r}>{r}</option>)}
      </select>
    </label>
  )
}

/** The files the role and step are told to read, and the step's brief: listed, never their text. */
function Instructions({ data }: { data: EffectiveContext }) {
  if (data.instructions.length === 0 && !data.stepBrief) return null
  return (
    <section className="space-y-2 rounded-md border border-border p-3">
      {data.instructions.length > 0 && (
        <>
          <h3 className="text-xs font-medium text-muted-foreground">
            Instructions{data.role ? ` for the ${data.role}` : ''}{data.step ? `, step ${data.step}` : ''}: read in order
          </h3>
          <ol className="list-decimal space-y-0.5 pl-5 text-xs">
            {data.instructions.map((f) => (
              <li key={f.path}>
                <span className="break-all font-mono">{f.path}</span>
                {(f.what || f.from) && <span className="text-muted-foreground"> ({[f.what, f.from].filter(Boolean).join(', ')})</span>}
              </li>
            ))}
          </ol>
        </>
      )}
      {data.stepBrief && (
        <>
          <h3 className="text-xs font-medium text-muted-foreground">Step brief</h3>
          <Markdown>{data.stepBrief}</Markdown>
        </>
      )}
    </section>
  )
}
