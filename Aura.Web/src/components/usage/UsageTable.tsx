// Responsibility: a table of usage rows: a label, then run time, tokens by kind and estimated cost.
import { fmtDuration } from '@/lib/time'
import { fmtCost, fmtTokens } from '@/lib/usage'
import type { UsageTotals } from '@/types/usage'

export interface UsageRow {
  id: string
  label: React.ReactNode
  /** Agent run time, where the row has one. */
  wallClockMs?: number
  usage: UsageTotals
}

export function UsageTable({ heading, rows }: { heading: string; rows: UsageRow[] }) {
  const timed = rows.some((r) => r.wallClockMs !== undefined)
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs tabular-nums">
        <thead className="text-muted-foreground">
          <tr className="border-b text-right">
            <th className="py-1 text-left font-medium">{heading}</th>
            {timed && <th className="pl-3 font-medium">Agent time</th>}
            <th className="pl-3 font-medium">Input</th>
            <th className="pl-3 font-medium">Output</th>
            <th className="pl-3 font-medium">Cache read</th>
            <th className="pl-3 font-medium">Cache write</th>
            <th className="pl-3 font-medium">Est. cost</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ id, label, wallClockMs, usage }) => (
            <tr key={id} className="border-b text-right last:border-0">
              <td className="max-w-xs truncate py-1 text-left">{label}</td>
              {timed && <td className="pl-3">{wallClockMs ? fmtDuration(wallClockMs) : '–'}</td>}
              <td className="pl-3">{fmtTokens(usage.inputTokens)}</td>
              <td className="pl-3">{fmtTokens(usage.outputTokens)}</td>
              <td className="pl-3">{fmtTokens(usage.cacheReadTokens)}</td>
              <td className="pl-3">{fmtTokens(usage.cacheCreationTokens)}</td>
              <td className="pl-3">{fmtCost(usage.costUsd)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
