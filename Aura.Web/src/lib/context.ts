// The 'context' property: guidance for whoever works a node, inherited down the tree.
export const INPUT_RELATION = 'context-input'
export const CONTEXT_PROPERTY = 'context'

/** Past this, an agent is better pointed at documents than handed the text. */
export const LONG_CONTEXT_CHARS = 4_000

export function ownContext(node: { properties?: Record<string, unknown> }): string {
  const value = node.properties?.[CONTEXT_PROPERTY]
  return typeof value === 'string' ? value : ''
}

/** The properties to edit as raw JSON: all but the context, which has its own editor. */
export function withoutContext(properties: Record<string, unknown> = {}): Record<string, unknown> {
  if (typeof properties[CONTEXT_PROPERTY] !== 'string') return properties
  return Object.fromEntries(Object.entries(properties).filter(([name]) => name !== CONTEXT_PROPERTY))
}
