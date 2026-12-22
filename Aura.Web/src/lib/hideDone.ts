// The "hide done" view of a work model: the choice, remembered in this browser, and what is left when it is on.
import { useState } from 'react'
import type { TreeNode } from '@/types/nodes'
import { AGENT_TYPE, isRunning } from './agents'
import type { WorkModel } from './workstream'

const HIDE_DONE_KEY = 'aura.work.hideDone'

export function useHideDone() {
  const [hide, setHide] = useState(() => localStorage.getItem(HIDE_DONE_KEY) === 'true')
  return [hide, (next: boolean) => { setHide(next); localStorage.setItem(HIDE_DONE_KEY, String(next)) }] as const
}

/**
 * The model without closed items and agents, nor anything under them. A running agent is never hidden: the closed
 * nodes above it stay, as holders. The root stays, whatever its status.
 */
export function withoutClosed(model: WorkModel): WorkModel {
  const kept = new Set<string>()
  const holders = new Set<string>()
  const working = (n: TreeNode) => n.type === AGENT_TYPE && isRunning(n)
  const holdsWorking = (n: TreeNode): boolean => (n.children ?? []).some((c) => working(c) || holdsWorking(c))
  const prune = (nodes: TreeNode[] = [], underClosed = false): TreeNode[] => nodes.flatMap((n) => {
    const closed = model.closed(n.status)
    // Below something closed, only the way to a running agent is left.
    if ((closed || underClosed) && !working(n) && !holdsWorking(n)) return []
    kept.add(n.key)
    if (closed) holders.add(n.key)
    return [{ ...n, children: prune(n.children, underClosed || closed) }]
  })
  const root = { ...model.root, children: prune(model.root.children) }
  return {
    ...model,
    root,
    holders,
    items: model.items.filter((i) => kept.has(i.node.key)),
    agents: model.agents.filter((a) => kept.has(a.node.key)),
  }
}
