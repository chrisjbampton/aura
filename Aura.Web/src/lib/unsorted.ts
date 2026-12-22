// The open work under something being closed, and which of it is still only proposed.
import type { NodeTree, TreeNode } from '@/types/nodes'

export function openDescendants(tree: NodeTree, closedStatuses: string[]): TreeNode[] {
  const closed = new Set(closedStatuses.map((s) => s.toLowerCase()))
  const walk = (nodes: TreeNode[] = []): TreeNode[] =>
    nodes.flatMap((n) => [...(closed.has((n.status ?? '').toLowerCase()) ? [] : [n]), ...walk(n.children)])
  return walk(tree.children)
}

export function splitUnsorted<T extends { status?: string }>(items: T[]): { open: T[]; unsorted: T[] } {
  const proposed = (i: T) => i.status?.toLowerCase() === 'proposed'
  return { open: items.filter((i) => !proposed(i)), unsorted: items.filter(proposed) }
}
