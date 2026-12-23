// The shape of the org chart: work items, then the agents on them, with helpers under their agent.
import type { TreeNode } from '@/types/nodes'
import { AGENT_TYPE } from './agents'
import { isWorkItem } from './workstream'

export interface OrgNode {
  node: TreeNode
  isAgent: boolean
  children: OrgNode[]
}

export function orgChildren(node: TreeNode): OrgNode[] {
  return (node.children ?? [])
    .filter((c) => c.type === AGENT_TYPE || isWorkItem(c))
    .map((c) => ({ node: c, isAgent: c.type === AGENT_TYPE, children: orgChildren(c) }))
    // Work first, in its manual order, then whoever is on the item itself.
    .sort((a, b) => Number(a.isAgent) - Number(b.isAgent))
}

/** Every box in these branches, set folded or open. */
export function foldAll(branches: OrgNode[], collapsed: boolean): Record<string, boolean> {
  return Object.fromEntries(branches.flatMap((b) =>
    [[b.node.key, collapsed], ...Object.entries(foldAll(b.children, collapsed))]))
}

/** Side by side when there is structure to compare under them; a plain run of leaves is stacked to stay narrow. */
export const spreadTopLevel = (branches: OrgNode[]) => branches.some((b) => b.children.some((c) => !c.isAgent))
