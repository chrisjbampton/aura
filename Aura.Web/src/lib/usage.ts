// Responsibility: fetching a node's usage report and wording its figures.
import { useQuery } from '@tanstack/react-query'
import { apiClient } from '@/api/client'
import type { UsageReport, UsageTotals } from '@/types/usage'

const POLL_MS = 15_000

async function getUsage(key: string): Promise<UsageReport> {
  const { data } = await apiClient.get<UsageReport>(`/api/nodes/${encodeURIComponent(key)}/usage`)
  // A server older than this UI answers an unknown API path with the app's own page.
  if (!data.totals) throw new Error('The Aura server does not provide usage yet: restart it on the current version.')
  return data
}

/** One request shared by everything on the page that shows the same node's usage. */
export function useUsage(key: string) {
  return useQuery({ queryKey: ['usage', key], queryFn: () => getUsage(key), refetchInterval: POLL_MS, enabled: !!key })
}

/** Every token the model processed or wrote, cached ones included. */
export const tokens = (u: UsageTotals) => u.inputTokens + u.outputTokens + u.cacheReadTokens + u.cacheCreationTokens

export function fmtCost(usd: number): string {
  if (usd > 0 && usd < 0.01) return '<$0.01'
  return `$${usd.toFixed(2)}`
}

/** "950", "12.3k", "4.5M" */
export function fmtTokens(count: number): string {
  if (count < 1_000) return String(count)
  if (count < 1_000_000) return `${(count / 1_000).toFixed(1)}k`
  return `${(count / 1_000_000).toFixed(1)}M`
}
