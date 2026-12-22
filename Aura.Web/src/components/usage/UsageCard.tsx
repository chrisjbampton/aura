// Responsibility: the run page's Usage card: a run's totals, by role and model, and by child item.
import { NodeAnchor } from '@/components/NodeAnchor'
import { Card, CardContent } from '@/components/ui/card'
import { UsageTable } from '@/components/usage/UsageTable'
import { fmtDuration } from '@/lib/time'
import { fmtCost, fmtTokens, tokens, useUsage } from '@/lib/usage'

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{value}</div>
    </div>
  )
}

export function UsageCard({ nodeKey }: { nodeKey: string }) {
  const { data, error } = useUsage(nodeKey)
  if (!data && !error) return null
  return (
    <Card>
      <CardContent className="space-y-4 pt-4">
        <h2 className="text-sm font-semibold">Usage</h2>
        {!data && <p className="text-sm text-destructive">{(error as Error).message}</p>}
        {data && (data.totals.requests === 0 ? (
          <p className="text-sm text-muted-foreground">
            No usage recorded. Claude Code sends it when telemetry is turned on: see “Usage and cost” in Aura’s README.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap gap-x-8 gap-y-2">
              <Figure label="Estimated cost" value={fmtCost(data.totals.costUsd)} />
              <Figure label="Tokens" value={fmtTokens(tokens(data.totals))} />
              <Figure label="Requests" value={String(data.totals.requests)} />
              <Figure label="Time in API" value={fmtDuration(data.totals.apiDurationMs)} />
              <Figure label="Agent time" value={fmtDuration(data.wallClock.agentMs)} />
              {data.wallClock.elapsedMs !== undefined && <Figure label="Elapsed" value={fmtDuration(data.wallClock.elapsedMs)} />}
              <Figure label="Orchestrator session (whole session)" value={fmtCost(data.orchestrator.costUsd)} />
            </div>
            <UsageTable heading="Role · model" rows={data.byRoleModel.map((r) => ({
              id: `${r.role}/${r.model}`, label: `${r.role ?? 'no role'} · ${r.model ?? 'unknown model'}`, usage: r.usage,
            }))} />
            <UsageTable heading="Role (all models)" rows={data.byRole.map((r) => ({
              id: r.role ?? '',
              label: `${r.role ?? 'no role'}${r.agents ? ` (${r.agents})` : ''}`,
              wallClockMs: r.wallClockMs,
              usage: r.usage,
            }))} />
            {data.byChild.length > 0 && (
              <UsageTable heading="Item" rows={data.byChild.map((c) => ({
                id: c.key,
                label: <><NodeAnchor nodeKey={c.key} title={c.title}>{c.key}</NodeAnchor> {c.title}</>,
                wallClockMs: c.agentWallClockMs,
                usage: c.usage,
              }))} />
            )}
          </>
        ))}
        {data && (
          <p className="text-xs text-muted-foreground">
            Costs are Claude Code’s client-side estimates, not billed amounts.
            {data.unattributed.requests > 0 &&
              ` Not counted here: ${data.unattributed.requests} requests (${fmtCost(data.unattributed.costUsd)}) made in the same period that no node claims.`}
          </p>
        )}
      </CardContent>
    </Card>
  )
}
