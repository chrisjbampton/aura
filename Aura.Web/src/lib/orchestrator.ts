// Whether the orchestrator of an agentic workstream is still there, from the heartbeat it keeps on the scope.
import type { TreeNode } from '@/types/nodes'
import { prop } from './agents'
import type { WorkModel } from './workstream'

const STALE_AFTER_MS = 10 * 60_000

export interface Heartbeat {
  /** The scope is open and nothing has been heard for too long. */
  stopped: boolean
  seenAt?: number
  /** Items answered since the orchestrator was last heard from. */
  unread: number
}

const time = (node: TreeNode, name: string) => {
  const value = Date.parse(prop(node, name) ?? '')
  return Number.isNaN(value) ? undefined : value
}

export function heartbeat(model: WorkModel, now: number): Heartbeat {
  const { root, items, closed } = model
  const seenAt = time(root, 'orchestratorSeenAt')
  const unread = [root, ...items.map((i) => i.node)].filter((n) => {
    const answered = time(n, 'answeredAt')
    return answered !== undefined && (seenAt === undefined || answered > seenAt)
  }).length
  const stopped = !closed(root.status) && (seenAt === undefined || now - seenAt > STALE_AFTER_MS)
  return { stopped, seenAt, unread }
}
