// The 'agent' node convention: properties and timing of a running AI agent.
const STALE_AFTER_MS = 20 * 60_000

export const AGENT_TYPE = 'agent'
export const POLL_RUNNING_MS = 5_000
export const POLL_IDLE_MS = 60_000

type WithProperties = { properties?: Record<string, unknown> }

export function prop(node: WithProperties, name: string): string | undefined {
  const value = node.properties?.[name]
  return typeof value === 'string' && value.trim() ? value : undefined
}

export function isRunning(node: { status?: string }): boolean {
  return node.status?.toLowerCase() === 'inprogress'
}

export function startedAt(node: WithProperties & { createdAt: string }): number {
  const declared = Date.parse(prop(node, 'startedAt') ?? '')
  return Number.isNaN(declared) ? Date.parse(node.createdAt) : declared
}

/** How long the agent has run, or ran. */
export function runTime(node: WithProperties & { createdAt: string; status?: string }, now: number): number | undefined {
  const ended = isRunning(node) ? now : Date.parse(prop(node, 'endedAt') ?? '')
  return Number.isNaN(ended) ? undefined : ended - startedAt(node)
}

export const QUIET_LABEL = 'Quiet for over 20 minutes'

/** A running agent not heard from for too long: since its last comment, or since its start if there is none. */
export function isQuiet(
  node: WithProperties & { createdAt: string; status?: string; authoredEvent?: { at: string } }, now: number,
): boolean {
  const heard = node.authoredEvent ? Date.parse(node.authoredEvent.at) : startedAt(node)
  return isRunning(node) && now - heard > STALE_AFTER_MS
}
