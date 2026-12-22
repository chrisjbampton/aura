// Loads the work tree behind a page and keeps it fresh.
import { useQuery } from '@tanstack/react-query'
import { getWorkTree, listVocab } from '@/api/nodes'
import type { NodeTree, TreeNode } from '@/types/nodes'
import { isRunning, POLL_IDLE_MS, POLL_RUNNING_MS } from './agents'
import { heardRecently } from './orchestrator'
import { buildModel } from './workstream'

const anyInProgress = (nodes: TreeNode[]): boolean => nodes.some((n) => isRunning(n) || anyInProgress(n.children ?? []))

/**
 * Quickly while anything is in progress or the orchestrator is being heard from, as that is when work is added,
 * moved and removed. An agent node need not be running at the time.
 */
const pollMs = (tree: NodeTree | undefined) =>
  tree && (anyInProgress([tree.root, ...tree.children]) || heardRecently(tree.root, Date.now()))
    ? POLL_RUNNING_MS : POLL_IDLE_MS

export const workTreeQuery = (key: string) => ({
  queryKey: ['worktree', key],
  queryFn: () => getWorkTree(key),
  staleTime: 0,
  refetchInterval: (query: { state: { data?: NodeTree } }) => pollMs(query.state.data),
})

/** Everything under a node, kept fresh. */
export function useWorkModel(key: string) {
  const { data: tree, error } = useQuery(workTreeQuery(key))
  const { data: vocab } = useQuery({ queryKey: ['vocab'], queryFn: listVocab, staleTime: 5 * 60_000 })

  const model = tree && vocab
    ? buildModel(tree, vocab.statuses.filter((s) => s.closed).map((s) => s.value))
    : undefined
  return { model, truncated: tree?.truncated, error: tree ? null : (error as Error | null) }
}
