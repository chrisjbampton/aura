import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getNode } from '@/api/nodes'
import { NodeAnchor } from '@/components/NodeAnchor'

/** A key found in prose: a link once the node is known to exist, plain text otherwise. */
export function NodeKeyLink({ nodeKey, children }: { nodeKey: string; children: ReactNode }) {
  const { data } = useQuery({ queryKey: ['node', nodeKey], queryFn: () => getNode(nodeKey), retry: false, staleTime: 60_000 })
  return data ? <NodeAnchor nodeKey={nodeKey}>{children}</NodeAnchor> : <>{children}</>
}
