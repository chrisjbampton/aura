// What a workstream page shows, derived from one work tree.
import type { EdgePeer, NodeTree, TreeNode } from '@/types/nodes'
import { AGENT_TYPE, isRunning, prop } from './agents'
import { answerKind, question, type AnswerKind } from './attention'

// Children that are references to things rather than work to be done.
const REFERENCE_TYPES = new Set([AGENT_TYPE, 'pr', 'slack', 'email', 'meeting', 'doc', 'datadog', 'link'])

export const isWorkItem = (node: { type: string }) => !REFERENCE_TYPES.has(node.type)
const isAgent = (node: { type: string }) => node.type === AGENT_TYPE

export interface AgentEntry {
  node: TreeNode
  /** The work item it is on (the root when it works on the whole stream). */
  item: TreeNode
  /** The agent that started it, when it is a helper. */
  parentKey?: string
}

export interface WorkItem {
  node: TreeNode
  depth: number
  /** Open blockers of this item and of everything above it. */
  blockers: EdgePeer[]
  /** No accepted, unfinished work under it, so it is something that can actually be picked up. */
  actionable: boolean
}

export interface WorkModel {
  root: TreeNode
  /** Descendant work items in tree order. */
  items: WorkItem[]
  agents: AgentEntry[]
  closed: (status?: string) => boolean
  /** Closed nodes still shown, only as the place of a running agent below them. */
  holders?: Set<string>
}

export function buildModel(tree: NodeTree, closedStatuses: string[]): WorkModel {
  const closedSet = new Set(closedStatuses.map((s) => s.toLowerCase()))
  const closed = (status?: string) => closedSet.has((status ?? '').toLowerCase())
  const root: TreeNode = { ...tree.root, children: tree.children }
  const items: WorkItem[] = []
  const agents: AgentEntry[] = []

  const openBlockers = (node: TreeNode) => node.edges.out.filter((e) => e.type === 'blocked-by' && !closed(e.status))

  // A child makes its parent a container only while it is part of that work: art runs on its own track, a proposal
  // is not accepted yet and closed work is finished. Work can sit below an agent node, so look through those.
  const holdsWork = (node: TreeNode): boolean => (node.children ?? []).some((c) =>
    isAgent(c) ? holdsWork(c) : isWorkItem(c) && c.type !== 'art' && !isProposed(c) && !closed(c.status))

  const walk = (node: TreeNode, item: TreeNode, depth: number, inherited: EdgePeer[]) => {
    for (const child of node.children ?? []) {
      if (isAgent(child)) {
        agents.push({ node: child, item, parentKey: isAgent(node) ? node.key : undefined })
        walk(child, item, depth, inherited)
      } else if (isWorkItem(child)) {
        const blockers = [...new Map([...inherited, ...openBlockers(child)].map((b) => [b.key, b])).values()]
          .filter((b) => b.key !== child.key)
        items.push({ node: child, depth, blockers, actionable: !holdsWork(child) })
        walk(child, child, depth + 1, blockers)
      }
    }
  }
  walk(root, root, 0, openBlockers(root))
  return { root, items, agents, closed }
}

export function runningAgentsOn(model: WorkModel, itemKey: string): AgentEntry[] {
  return model.agents.filter((a) => a.item.key === itemKey && isRunning(a.node))
}

export function statusCounts(items: WorkItem[]): [string, number][] {
  const counts = new Map<string, number>()
  for (const { node } of items) counts.set(node.status ?? 'No status', (counts.get(node.status ?? 'No status') ?? 0) + 1)
  const order = ['done', 'inprogress', 'active', 'waiting', 'escalated', 'blocked', 'pending']
  const rank = (s: string) => (order.indexOf(s.toLowerCase()) + 1) || order.length + 1
  return [...counts].sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
}

export const isProposed = (node: TreeNode) => statusIs(node, 'proposed')
const statusIs = (node: TreeNode, ...names: string[]) => names.includes((node.status ?? '').toLowerCase())

export interface Attention {
  node: TreeNode
  kind: AnswerKind
  /** What is asked of the person, when the item says. */
  question?: string
  /** A short label for the line: the question, else what sort of wait it is. */
  reason: string
}

/** Items that need the user: questions, and gates that can be judged now. */
export function waitingOnYou(model: WorkModel): Attention[] {
  return model.items.flatMap(({ node, blockers }) => {
    const kind = answerKind(node, { closed: model.closed(node.status), blocked: blockers.length > 0 })
    const asked = question(node)
    return kind ? [{ node, kind, question: asked, reason: asked ?? (kind === 'gate' ? 'Gate' : node.status!) }] : []
  })
}

export function readyNext(model: WorkModel): WorkItem[] {
  return model.items.filter((i) => i.actionable && statusIs(i.node, 'pending') && i.blockers.length === 0)
}

export function blockedItems(model: WorkModel): WorkItem[] {
  return model.items.filter((i) =>
    i.actionable && !model.closed(i.node.status) && !isProposed(i.node) && (i.blockers.length > 0 || statusIs(i.node, 'blocked')))
}

export interface Proposal {
  node: TreeNode
  parent?: EdgePeer
  /** The node's proposedBy, else whoever linked it to its parent (aura keeps no creation event). */
  proposedBy?: string
}

/** Work suggested outside someone's task, waiting to be triaged. */
export function proposedItems(model: WorkModel): Proposal[] {
  return model.items.filter((i) => isProposed(i.node)).map(({ node }) => {
    const parent = node.edges.out.find((e) => e.type === 'parent')
    return { node, parent, proposedBy: prop(node, 'proposedBy') ?? parent?.createdBy }
  })
}

export interface AgentGroup {
  /** agentId when given, so one agent spawned on several items is listed once. */
  id: string
  entries: AgentEntry[]
  running: boolean
  helpers: AgentGroup[]
}

/** Agents with the work they did, helpers nested under the agent that started them. */
export function agentGroups(model: WorkModel): AgentGroup[] {
  const groups = new Map<string, AgentGroup>()
  const groupOfKey = new Map<string, AgentGroup>()
  for (const entry of model.agents) {
    const id = prop(entry.node, 'agentId') ?? entry.node.key
    const group = groups.get(id) ?? { id, entries: [], running: false, helpers: [] }
    group.entries.push(entry)
    group.running ||= isRunning(entry.node)
    groups.set(id, group)
    groupOfKey.set(entry.node.key, group)
  }

  const top: AgentGroup[] = []
  for (const group of groups.values()) {
    const parentKey = group.entries[0].parentKey
    const parent = parentKey ? groupOfKey.get(parentKey) : undefined
    if (parent && parent !== group) parent.helpers.push(group)
    else top.push(group)
  }
  const running = (g: AgentGroup) => Number(g.running)
  return top.sort((a, b) => running(b) - running(a))
}
