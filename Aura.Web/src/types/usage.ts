// Responsibility: the shape of GET /api/nodes/{key}/usage. Fields the server has no value for are left out.
export interface UsageTotals {
  requests: number
  costUsd: number
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheCreationTokens: number
  apiDurationMs: number
}

export interface UsageReport {
  key: string
  totals: UsageTotals
  orchestrator: UsageTotals
  unrecordedAgents: UsageTotals
  agents: { key: string; title: string; role?: string; wallClockMs?: number; usage: UsageTotals }[]
  byRole: { role?: string; agents: number; wallClockMs: number; usage: UsageTotals }[]
  byRoleModel: { role?: string; model?: string; usage: UsageTotals }[]
  byChild: { key: string; type: string; title: string; agentWallClockMs: number; usage: UsageTotals }[]
  wallClock: { agentMs: number; elapsedMs?: number }
  unattributed: UsageTotals
  costBasis: string
}
