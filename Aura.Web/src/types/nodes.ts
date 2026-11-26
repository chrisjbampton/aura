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
  createdAt: string
  updatedAt: string
  version: string
}

export interface NodeFull extends NodeSummary {
  body?: string
  properties?: Record<string, unknown>
}

export interface EdgePeer {
  type: string
  rank: number
  key: string
  nodeType: string
  title: string
  status?: string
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
  edges: { out: EdgePeer[]; in: EdgePeer[] }
  events: NodeEvent[]
  eventCount: number
}

export interface NodeList {
  count: number
  truncated?: boolean
  nodes: NodeSummary[]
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
