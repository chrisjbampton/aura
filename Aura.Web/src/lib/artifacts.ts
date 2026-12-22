// Artifacts: 'doc' and 'link' reference nodes joined to work with the 'links' relation.
import type { EdgePeer } from '@/types/nodes'
import { prop } from './agents'

const ARTIFACT_TYPES = new Set(['doc', 'link'])

export interface Artifact {
  key: string
  title: string
  kind: string
  target?: string
  /** Keys of the nodes it is linked from. */
  sources: string[]
}

/** The artifacts linked from any of the nodes, one entry per reference however many nodes share it. */
export function collectArtifacts(nodes: { key: string; edges: { out: EdgePeer[] } }[]): Artifact[] {
  const byKey = new Map<string, Artifact>()
  for (const node of nodes) {
    for (const peer of node.edges.out) {
      if (peer.type !== 'links' || !ARTIFACT_TYPES.has(peer.nodeType)) continue
      const known = byKey.get(peer.key)
      if (known) known.sources.push(node.key)
      else byKey.set(peer.key, {
        key: peer.key, title: peer.title, kind: prop(peer, 'kind') ?? 'other', target: prop(peer, 'url'), sources: [node.key],
      })
    }
  }
  return [...byKey.values()]
}

export function groupByKind(artifacts: Artifact[]): [string, Artifact[]][] {
  const groups = new Map<string, Artifact[]>()
  for (const a of artifacts) groups.set(a.kind, [...(groups.get(a.kind) ?? []), a])
  return [...groups].sort(([a], [b]) => a.localeCompare(b))
}

export type ArtifactTarget =
  | { how: 'web'; url: string }
  | { how: 'markdown' | 'image' | 'html'; path: string }
  | { how: 'none' }

/** How a target can be opened: in a new tab, previewed from an allowed root, or not at all. */
export function classifyTarget(target: string | undefined): ArtifactTarget {
  if (!target) return { how: 'none' }
  if (/^https?:\/\//i.test(target)) return { how: 'web', url: target }
  // file:///C:/x and file:///home/x both become plain paths.
  const path = /^file:\/\//i.test(target)
    ? decodeURIComponent(target.replace(/^file:\/\//i, '')).replace(/^\/([a-z]:)/i, '$1')
    : target
  if (/\.(md|markdown)$/i.test(path)) return { how: 'markdown', path }
  if (/\.(png|jpe?g|gif|webp)$/i.test(path)) return { how: 'image', path }
  if (/\.html?$/i.test(path)) return { how: 'html', path }
  return { how: 'none' }
}
