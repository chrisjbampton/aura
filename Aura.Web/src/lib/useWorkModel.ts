import { useQuery } from '@tanstack/react-query'
import { getWorkTree, listVocab } from '@/api/nodes'
import type { TreeNode } from '@/types/nodes'
import { AGENT_TYPE, isRunning, POLL_IDLE_MS, POLL_RUNNING_MS } from './agents'
import { buildModel } from './workstream'

const anyRunning = (nodes: TreeNode[]): boolean =>
  nodes.some((n) => (n.type === AGENT_TYPE && isRunning(n)) || anyRunning(n.children ?? []))

/** Everything under a node, kept fresh: quickly while an agent is running there. */
export function useWorkModel(key: string) {
  const { data: tree, error } = useQuery({
    queryKey: ['worktree', key],
    queryFn: () => getWorkTree(key),
    staleTime: 0,
    refetchInterval: (query) => anyRunning(query.state.data?.children ?? []) ? POLL_RUNNING_MS : POLL_IDLE_MS,
  })
  const { data: vocab } = useQuery({ queryKey: ['vocab'], queryFn: listVocab, staleTime: 5 * 60_000 })

  const model = tree && vocab
    ? buildModel(tree, vocab.statuses.filter((s) => s.closed).map((s) => s.value))
    : undefined
  return { model, truncated: tree?.truncated, error: tree ? null : (error as Error | null) }
}
