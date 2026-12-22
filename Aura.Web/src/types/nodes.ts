// Mirrors the Aura.Api node model. The API omits null fields, so every optional field is `?`.

export interface NodeSummary {
  id: number
  key: string
  type: string
  title: string
  status?: string
  priority?: number
  tags?: string
  sourceType?: string
  sourceId?: string
  syncedAt?: string
  snoozedUntil?: string
  snoozed: boolean
  parent?: string
  /** Listed only because something below it matched (keepAncestors). */
  ancestorOnly?: boolean
  createdAt: string
  updatedAt: string
  version: string
}

export interface NodeFull extends NodeSummary {
  body?: string
  properties?: Record<string, unknown>
  /** With ancestors=true: nearest first, ending at the workstream or project. */
  ancestors?: AncestorRef[]
  /** With authoredEvent=true: the latest event this node wrote on itself or the work it is under. */
  authoredEvent?: EventSummary
}

export interface AncestorRef {
  key: string
  type: string
  title: string
  status?: string
}

export interface EventSummary {
  kind: string
  text: string
  author?: string
  at: string
}

export interface Edges {
  out: EdgePeer[]
  in: EdgePeer[]
}

/** A node of /tree?full=true&edges=true&lastEvent=true. */
export interface TreeNode {
  id: number
  key: string
  type: string
  title: string
  status?: string
  priority?: number
  tags?: string
  body?: string
  properties?: Record<string, unknown>
  createdAt: string
  updatedAt: string
  edges: Edges
  lastEvent?: EventSummary
  /** The latest event this node wrote on itself or the work it is under. */
  authoredEvent?: EventSummary
  children?: TreeNode[]
}

export interface NodeTree {
  root: Omit<TreeNode, 'children'>
  truncated?: boolean
  children: TreeNode[]
}

export interface ContextSection {
  key: string
  type: string
  title: string
  context: string
  /** Set when the guidance is meant only for this role (the node's contextFor). */
  role?: string
}

/** A file an agent reads for its role or step, from the scope's team profile. Only where it is, never its text. */
export interface ContextInstruction {
  path: string
  from?: string
  what?: string
}

/** An artifact to be read before working the node, and the node it was set on. */
export interface ContextInput {
  key: string
  title: string
  kind?: string
  target?: string
  from: { key: string; type: string; title: string }
}

/** /nodes/{key}/context: what an agent working the node is handed. */
export interface EffectiveContext {
  key: string
  /** How to read levels that disagree; absent when there is no context. */
  preamble?: string
  sections: ContextSection[]
  inputs: ContextInput[]
  markdown: string
  /** Length of the guidance and inputs alone: what the person writes. */
  totalChars: number
  /** The role it was put together for: the one asked for, else the role of the node's step. */
  role?: string
  step?: string
  instructions: ContextInstruction[]
  stepBrief?: string
  /** The roles of the scope's team, when it has a profile. */
  roles: string[]
}

export interface AnswerBody {
  decision?: 'approved' | 'changes'
  answer?: string
  note?: string
}

/** /nodes/{key}/resume: how to carry on a scope's orchestrator. */
export interface Resume {
  command?: string
  shell: 'powershell' | 'sh'
  repo?: string
  workItem: string
  problems: { field: string; message: string }[]
  canLaunch: boolean
}

export interface AuthoredEvent {
  id: number
  kind: string
  text: string
  at: string
  nodeKey: string
  nodeTitle: string
}

export interface EdgePeer {
  type: string
  rank: number
  key: string
  nodeType: string
  title: string
  status?: string
  /** Only on the targets of 'links' relations. */
  properties?: Record<string, unknown>
  /** Who added the relation. */
  createdBy?: string
}

export interface NodeEvent {
  id: number
  kind: string
  text: string
  author?: string
  at: string
}

export interface NodeDetail {
  node: NodeFull
  edges: Edges
  events: NodeEvent[]
  eventCount: number
}

export interface NodeList<T extends NodeSummary = NodeSummary> {
  count: number
  truncated?: boolean
  nodes: T[]
}

export interface WriteResult {
  warnings?: string[]
  error?: string
  currentVersion?: string
}

export interface Counts {
  byType: Record<string, Record<string, number>>
  totals: Record<string, number>
  closedStatuses: string[]
}

export interface Vocab {
  types: { value: string; description?: string }[]
  statuses: { value: string; appliesTo?: string; closed: boolean; description?: string }[]
  relations: { value: string; description?: string }[]
}

export interface ListParams {
  updatedSince?: string
  closedSince?: string
  keepAncestors?: boolean
  type?: string
  status?: string
  excludeStatus?: string
  tag?: string
  q?: string
  parent?: string
  roots?: boolean
  rel?: string
  of?: string
  dir?: 'in' | 'out'
  syncedBefore?: string
  includeClosed?: boolean
  includeSnoozed?: boolean
  snoozedOnly?: boolean
  sort?: 'updated'
  limit?: number
  full?: boolean
  ancestors?: boolean
  authoredEvent?: boolean
}

export interface UpdateBody {
  key?: string
  type?: string
  title?: string
  status?: string
  priority?: number
  body?: string
  tags?: string
  snoozeDays?: number
  unsnooze?: boolean
  properties?: Record<string, unknown>
  note?: string
  author?: string
  expectedVersion?: string
}
