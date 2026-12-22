// The "hide done" view of a work model: the choice, remembered in this browser, and what is left when it is on.
import { useState } from 'react'
import type { TreeNode } from '@/types/nodes'
import type { WorkModel } from './workstream'

const HIDE_DONE_KEY = 'aura.work.hideDone'

export function useHideDone() {
  const [hide, setHide] = useState(() => localStorage.getItem(HIDE_DONE_KEY) === 'true')
  return [hide, (next: boolean) => { setHide(next); localStorage.setItem(HIDE_DONE_KEY, String(next)) }] as const
}

/** The model without closed items and agents, nor anything under them. The root stays, whatever its status. */
export function withoutClosed(model: WorkModel): WorkModel {
  const kept = new Set<string>()
  const prune = (nodes: TreeNode[] = []): TreeNode[] => nodes
    .filter((n) => !model.closed(n.status))
    .map((n) => { kept.add(n.key); return { ...n, children: prune(n.children) } })
  const root = { ...model.root, children: prune(model.root.children) }
  return {
    ...model,
    root,
    items: model.items.filter((i) => kept.has(i.node.key)),
    agents: model.agents.filter((a) => kept.has(a.node.key)),
  }
}
