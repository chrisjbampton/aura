// Which nodes have a work view, and where it is.
const WORK_VIEW_TYPES = new Set(['workstream', 'project', 'epic'])

export const hasWorkView = (type: string) => WORK_VIEW_TYPES.has(type.toLowerCase())

export function workHref(key: string): string {
  return `/work/${encodeURIComponent(key)}`
}
