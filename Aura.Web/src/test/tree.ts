// Builds the work trees and models that tests read, in the shape the tree API returns them.
import type { EdgePeer, NodeTree, TreeNode } from '@/types/nodes'
import { buildModel } from '@/lib/workstream'

export const CLOSED = ['Done', 'Failed']

export function node(key: string, fields: Partial<TreeNode> = {}, children: TreeNode[] = []): TreeNode {
  return {
    id: 0, key, type: 'task', title: `Title of ${key}`, status: 'Pending',
    createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    edges: { out: [] as EdgePeer[], in: [] }, children, ...fields,
  }
}

export const tree = (children: TreeNode[], root: Partial<TreeNode> = {}): NodeTree =>
  ({ root: node('RUN', { type: 'agentic-workstream', status: 'Active', ...root }), children })

export const model = (children: TreeNode[], root: Partial<TreeNode> = {}) => buildModel(tree(children, root), CLOSED)
