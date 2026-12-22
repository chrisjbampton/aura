// Which items are stuck until the person does something, and what they are being asked.
import { prop } from './agents'

export type AnswerKind = 'gate' | 'question'

type Item = { status?: string; tags?: string | null; properties?: Record<string, unknown> }

export const isGate = (node: Item) => node.tags?.split(',').some((t) => t.trim().toLowerCase() === 'gate') ?? false

const statusIs = (node: Item, ...values: string[]) => values.includes(node.status?.toLowerCase() ?? '')

/** `blocked`: something it depends on is still open, so a gate cannot be judged yet. */
export function answerKind(node: Item, { closed, blocked }: { closed: boolean; blocked: boolean }): AnswerKind | undefined {
  if (closed || statusIs(node, 'proposed')) return undefined
  const asked = statusIs(node, 'waiting', 'escalated')
  if (!isGate(node)) return asked ? 'question' : undefined
  // After "request changes" a gate is out of the person's hands until it is set waiting again.
  const open = !blocked && !statusIs(node, 'blocked') && prop(node, 'decision') !== 'changes'
  return asked || open ? 'gate' : undefined
}

export function question(node: Item): string | undefined {
  const escalation = node.properties?.escalation as { question?: string } | undefined
  return escalation?.question ?? prop(node, 'waitingOn')
}

/** The one-click answers offered, and which of them is recommended. */
export function answerOptions(node: Item): { options: string[]; recommended?: string } {
  const raw = node.properties?.options
  const options = Array.isArray(raw) ? raw.filter((o): o is string => typeof o === 'string' && !!o.trim()) : []
  return { options, recommended: prop(node, 'recommended') }
}
