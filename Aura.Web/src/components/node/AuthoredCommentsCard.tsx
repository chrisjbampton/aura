import { useQuery } from '@tanstack/react-query'
import { listAuthoredEvents } from '@/api/nodes'
import { NodeAnchor } from '@/components/NodeAnchor'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { fmtDateLong } from '@/lib/utils'

/** What an agent has said, wherever it said it: agents comment on the work they are doing, not on themselves. */
export function AuthoredCommentsCard({ nodeKey, pollMs }: { nodeKey: string; pollMs: number }) {
  const { data, error } = useQuery({ queryKey: ['authored', nodeKey], queryFn: () => listAuthoredEvents(nodeKey), refetchInterval: pollMs })
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">Comments by this agent{data && ` (${data.count}${data.truncated ? '+' : ''})`}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {error && <p className="text-sm text-destructive">{(error as Error).message}</p>}
        {data?.count === 0 && <p className="text-sm text-muted-foreground">None yet.</p>}
        {data?.events.map((e) => (
          <div key={e.id} className="border-l-2 border-border pl-3 text-sm">
            <div className="text-xs text-muted-foreground">
              {fmtDateLong(e.at)} · {e.kind} · on{' '}
              <NodeAnchor nodeKey={e.nodeKey} className="hover:underline"><span className="font-mono">{e.nodeKey}</span> {e.nodeTitle}</NodeAnchor>
            </div>
            <div className="whitespace-pre-wrap">{e.text}</div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
