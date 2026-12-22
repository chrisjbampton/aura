// Which nodes have a work view, and where it is.
export const AGENTIC_TYPE = 'agentic-workstream'

const WORK_VIEW_TYPES = new Set(['workstream', 'project', 'epic', AGENTIC_TYPE])

export const hasWorkView = (type: string) => WORK_VIEW_TYPES.has(type.toLowerCase())

export const agenticHref = (key: string) => `/agentic/${encodeURIComponent(key)}`

/** An agentic workstream has its own page; other work containers share the generic one. */
export function workViewHref(node: { type: string; key: string }): string {
  return node.type.toLowerCase() === AGENTIC_TYPE ? agenticHref(node.key) : `/work/${encodeURIComponent(node.key)}`
}
