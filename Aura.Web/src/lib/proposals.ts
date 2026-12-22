// Sorting proposed work: where it can go, and the writes that accept, merge or reject it. Each writes a note
// saying what was decided and why, which the server records as an event by the person.
import { addEdge, moveNode, updateNode } from '@/api/nodes'
import type { TreeNode, Vocab } from '@/types/nodes'
import { isProposed, type WorkModel } from './workstream'

const DUPLICATE_RELATION = 'related'
const ACCEPTED_STATUS = 'Pending'

/** The closed status to use: the first preferred one the vocabulary has for this type, else any closed one. */
export function closingStatus(vocab: Vocab, type: string, preferred: string[]): string | undefined {
  const closed = vocab.statuses.filter((s) => s.closed && (!s.appliesTo || s.appliesTo === type)).map((s) => s.value)
  return preferred.map((p) => closed.find((c) => c.toLowerCase() === p.toLowerCase())).find(Boolean) ?? closed[0]
}

export const rejectedStatus = (vocab: Vocab, type: string) => closingStatus(vocab, type, ['Rejected', 'Failed'])
export const mergedStatus = (vocab: Vocab, type: string) => closingStatus(vocab, type, ['Duplicate', 'Done'])

export interface Choice {
  node: TreeNode
  depth: number
}

const keysUnder = (node: TreeNode): string[] => [node.key, ...(node.children ?? []).flatMap(keysUnder)]

/** Every work item that is not the proposal or part of it. */
function others(model: WorkModel, proposal: TreeNode): Choice[] {
  const own = new Set(keysUnder(proposal))
  return model.items.filter((i) => !own.has(i.node.key)).map(({ node, depth }) => ({ node, depth: depth + 1 }))
}

/** Where a proposal can be accepted to: the run itself, or open work already accepted. */
export const destinations = (model: WorkModel, proposal: TreeNode): Choice[] => [
  { node: model.root, depth: 0 },
  ...others(model, proposal).filter(({ node }) => !model.closed(node.status) && !isProposed(node)),
]

/** What a proposal can duplicate: finished work and other proposals included. */
export const duplicates = (model: WorkModel, proposal: TreeNode): Choice[] => others(model, proposal)

const note = (decision: string, why: string) => (why.trim() ? `${decision}: ${why.trim()}` : decision)

export async function acceptProposal(key: string, parentKey: string, why: string): Promise<void> {
  await moveNode(key, parentKey, null)
  await updateNode(key, { status: ACCEPTED_STATUS, note: note(`Accepted proposal under ${parentKey}`, why) })
}

export async function mergeProposal(key: string, duplicateOf: string, status: string, why: string): Promise<void> {
  await addEdge(key, DUPLICATE_RELATION, duplicateOf)
  await updateNode(key, { status, note: note(`Merged proposal into ${duplicateOf}`, why) })
}

export async function rejectProposal(key: string, status: string, reason: string): Promise<void> {
  if (!reason.trim()) throw new Error('Say why it is rejected')
  await updateNode(key, { status, note: note('Rejected proposal', reason) })
}
