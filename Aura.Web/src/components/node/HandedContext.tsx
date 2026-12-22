import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { getContext } from '@/api/nodes'
import { Markdown } from '@/components/Markdown'
import { NodeAnchor } from '@/components/NodeAnchor'
import { InputList } from '@/components/node/InputList'
import { LONG_CONTEXT_CHARS } from '@/lib/context'

/** What an agent working this node is handed: the saved context of everything above it, then its own, and the inputs. */
export function HandedContext({ nodeKey, pollMs }: { nodeKey: string; pollMs: number }) {
  const [open, setOpen] = useState(false)
  const { data, error } = useQuery({ queryKey: ['context', nodeKey], queryFn: () => getContext(nodeKey), refetchInterval: pollMs })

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
      {open && data?.preamble && <p className="text-xs text-muted-foreground">{data.preamble}</p>}
      {open && data && (data.sections.length === 0
        ? <p className="text-sm text-muted-foreground">No context is set on this node or anything above it.</p>
        : data.sections.map((s) => (
          <section key={s.key} className="rounded-md border border-border p-3">
            <h3 className="mb-2 text-xs font-medium text-muted-foreground">
              Context from {s.type}{' '}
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
