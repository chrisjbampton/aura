import axios from 'axios'
import { apiClient, API_BASE } from './client'

export type AppSettings = {
  userName?: string; resumeCommand?: string; resumeCommandDefault?: string
  docs: {
    workItemsRoot: string; archiveRoot: string; workItemsExists: boolean; archiveIsDefault: boolean; previewRoots: string[]
  }
  runtime: { platform: 'windows' | 'macos' | 'linux'; databasePath: string; urls: string; version?: string }
}

export async function getSettings(): Promise<AppSettings> {
  const { data } = await apiClient.get<AppSettings>('/api/settings')
  return data
}

/** A field left undefined is unchanged; an empty string (or list) clears it. */
export async function saveSettings(body: {
  workItemsRoot?: string; archiveRoot?: string; previewRoots?: string[]; userName?: string; resumeCommand?: string
}): Promise<AppSettings> {
  try {
    const { data } = await apiClient.put<AppSettings>('/api/settings', body)
    return data
  } catch (e) {
    if (axios.isAxiosError(e) && e.response?.data?.error) throw new Error(e.response.data.error)
    throw e
  }
}

export const EXPORT_URL = `${API_BASE}/api/export`

export type ImportResult = { ok: boolean; imported: { nodes: number; edges: number; events: number; vocabulary: number } }

/** Sends an export file to the server. Without replace, the server refuses a database that already has nodes (409). */
export async function importData(file: File, replace: boolean): Promise<ImportResult> {
  try {
    const { data } = await apiClient.post<ImportResult>(`/api/import${replace ? '?replace=true' : ''}`, await file.text())
    return data
  } catch (e) {
    if (axios.isAxiosError(e) && e.response?.data?.error) throw new Error(e.response.data.error)
    throw e
  }
}
