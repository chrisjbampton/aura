// The work suggested during a run that nobody has sorted yet, with the means to sort it.
import { NodeAnchor } from '@/components/NodeAnchor'
import { NodeLink, TypeBadge } from '@/components/NodeBits'
import { ProposalActions } from '@/components/proposals/ProposalActions'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { proposedItems, type WorkModel } from '@/lib/workstream'

export function ProposalsCard({ model }: { model: WorkModel }) {
  const proposed = proposedItems(model)
  if (proposed.length === 0) return null
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-sm">Proposals ({proposed.length})</CardTitle></CardHeader>
      <CardContent className="divide-y divide-border">
        {proposed.map(({ node, parent, proposedBy }) => (
          <div key={node.key} className="space-y-1 py-2 text-sm">
            <div className="flex items-center gap-2">
              <TypeBadge type={node.type} />
              <div className="min-w-0 flex-1 truncate"><NodeLink node={node} /></div>
            </div>
            <div className="truncate text-xs text-muted-foreground">
              {parent && <>under <NodeAnchor nodeKey={parent.key} title={parent.title} className="font-mono hover:underline">{parent.key}</NodeAnchor></>}
              {proposedBy && ` · proposed by ${proposedBy}`}
            </div>
            <ProposalActions model={model} proposal={node} />
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
