import { useNavigate, useParams } from 'react-router-dom'
import { NodeDetailView } from '@/components/node/NodeDetailView'

/** The direct link to a node. Inside the app, nodes open in the modal instead. */
export function NodeDetail() {
  const { key = '' } = useParams()
  const nav = useNavigate()
  return <NodeDetailView key={key} nodeKey={key} onDeleted={() => nav('/nodes')} />
}
