// Responsibility: read a scope's team profile (its 'profile' property: the project's resolved Aura team, copied there
// by the orchestrator) into the shape the run page shows. Only names, models, steps and file paths: never instructions.
export interface TeamFile { path: string; from?: string; what?: string }
export interface TeamRole { name: string; agent: string; model?: string; description?: string; source?: string; queue?: string; files: TeamFile[] }
export interface TeamStep { id: string; title?: string; role?: string; model?: string; gate?: string; brief?: string; files: TeamFile[] }
export interface TeamOutline { kind: string; title: string; steps: TeamStep[] }
export interface Team {
  project?: string
  commit?: string
  profileHash?: string
  resolvedAt?: string
  pluginVersion?: string
  uncommittedChanges?: boolean
  roles: TeamRole[]
  outlines: TeamOutline[]
}

export const PROFILE_PROPERTY = 'profile'

const obj = (v: unknown): Record<string, unknown> | undefined =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined
const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined)

function files(v: unknown): TeamFile[] {
  if (!Array.isArray(v)) return []
  return v.flatMap((f) => typeof f === 'string' ? [{ path: f }]
    : obj(f) && str(obj(f)!.path) ? [{ path: str(obj(f)!.path)!, from: str(obj(f)!.from), what: str(obj(f)!.what) }] : [])
}

/** The team a scope's node carries, or undefined when it has none. */
export function teamOf(node: { properties?: Record<string, unknown> }): Team | undefined {
  const p = obj(node.properties?.[PROFILE_PROPERTY])
  if (!p) return undefined
  const roles = Object.entries(obj(p.roles) ?? {}).flatMap(([name, r]) => {
    const role = obj(r)
    return role && str(role.agent) ? [{
      name, agent: str(role.agent)!, model: str(role.model), description: str(role.description),
      source: str(role.source), queue: str(role.queue), files: files(role.instructions),
    }] : []
  })
  const outlines = Object.entries(obj(p.outlines) ?? {}).map(([kind, o]) => ({
    kind,
    title: str(obj(o)?.title) ?? kind,
    steps: (Array.isArray(obj(o)?.steps) ? (obj(o)!.steps as unknown[]) : []).flatMap((s) => {
      const step = obj(s)
      return step && str(step.id) ? [{
        id: str(step.id)!, title: str(step.title), role: str(step.role), model: str(step.model),
        gate: str(step.gate), brief: str(step.brief), files: files(step.instructions),
      }] : []
    }),
  }))
  return {
    project: str(p.project), commit: str(p.commit), profileHash: str(p.profileHash), resolvedAt: str(p.resolvedAt),
    pluginVersion: str(obj(p.plugin)?.version), uncommittedChanges: p.uncommittedChanges === true, roles, outlines,
  }
}
