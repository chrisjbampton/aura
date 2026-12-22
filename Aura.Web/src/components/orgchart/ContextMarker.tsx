import { ScrollText } from 'lucide-react'
import { ownContext } from '@/lib/context'

/** Shows that a box has context of its own, beyond what it inherits. */
export function ContextMarker({ node }: { node: { properties?: Record<string, unknown> } }) {
  if (!ownContext(node).trim()) return null
  return (
    <span title="Has its own context" role="img" aria-label="Has its own context" className="flex shrink-0 text-sky-600 dark:text-sky-400">
      <ScrollText size={13} />
    </span>
  )
}
