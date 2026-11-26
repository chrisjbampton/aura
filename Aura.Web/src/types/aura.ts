// Work-item documentation folders served by /api/files (unchanged by the node model).
export interface WorkItemFolder {
  folder: string
  numericId: number | null
  taskType: string | null
  descSlug: string
  files: string[]
  nodeKey?: string
  nodeType?: string
  nodeTitle?: string
  nodeStatus?: string
}
