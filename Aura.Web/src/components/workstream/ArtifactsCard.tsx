import { ArtifactList } from '@/components/ArtifactList'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { collectArtifacts } from '@/lib/artifacts'
import type { WorkModel } from '@/lib/workstream'

/** Everything produced anywhere under the root. */
export function ArtifactsCard({ model }: { model: WorkModel }) {
  const artifacts = collectArtifacts([model.root, ...model.items.map((i) => i.node), ...model.agents.map((a) => a.node)])
  return (
    <Card>
      <CardHeader className="pb-2"><CardTitle className="text-sm">Artifacts ({artifacts.length})</CardTitle></CardHeader>
      <CardContent><ArtifactList artifacts={artifacts} showSources /></CardContent>
    </Card>
  )
}
