// Responsibility: the one-line cost and token figure on an agent's box in a run's org chart.
import { useParams } from 'react-router-dom'
import { fmtCost, fmtTokens, tokens, useUsage } from '@/lib/usage'

/** Reads the report of the page's run, so the chart does not have to pass it down. Nothing shows without data. */
export function AgentUsage({ agentKey }: { agentKey: string }) {
  const { key = '' } = useParams()
  const { data } = useUsage(key)
  const usage = data?.agents.find((a) => a.key === agentKey)?.usage
  if (!usage?.requests) return null
  return (
    <div className="truncate text-muted-foreground" title="Cost is Claude Code's client-side estimate">
      {fmtCost(usage.costUsd)} · {fmtTokens(tokens(usage))} tokens
    </div>
  )
}
