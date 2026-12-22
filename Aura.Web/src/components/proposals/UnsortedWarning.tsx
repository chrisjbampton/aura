// Says which proposals are still unsorted under something being closed.
import { TriangleAlert } from 'lucide-react'
import type { TreeNode } from '@/types/nodes'

export function UnsortedWarning({ items }: { items: Pick<TreeNode, 'key' | 'title' | 'status'>[] }) {
  if (items.length === 0) return null
  return (
    <div role="alert" className="space-y-1 rounded-md border border-amber-400 bg-amber-50 p-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
      <div className="flex items-center gap-1 font-semibold">
        <TriangleAlert size={14} />
        {items.length} {items.length === 1 ? 'proposal has' : 'proposals have'} not been sorted
      </div>
      <p className="text-xs">Accept, merge or reject {items.length === 1 ? 'it' : 'them'} in the run's Proposals section.</p>
      <ul className="max-h-40 overflow-y-auto">
        {items.map((n) => (
          <li key={n.key} className="truncate"><span className="font-mono text-xs">{n.key}</span> {n.title}</li>
        ))}
      </ul>
    </div>
  )
}
