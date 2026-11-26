import axios from 'axios'
import { apiClient, API_BASE } from './client'
import type { WorkItemFolder } from '../types/aura'

export async function listWorkItems(): Promise<WorkItemFolder[]> {
  const { data } = await apiClient.get<WorkItemFolder[]>('/api/files/workitems')
  return data
}

export function getWorkItemFileUrl(folder: string, filename: string): string {
  return `${API_BASE}/api/files/workitems/${encodeURIComponent(folder)}/${encodeURIComponent(filename)}`
}

export async function archiveWorkItemFolder(folder: string): Promise<void> {
  try {
    await apiClient.post(`/api/files/workitems/${encodeURIComponent(folder)}/archive`)
  } catch (e) {
    // Surface the API's reason (e.g. "already exists in story-archive") rather than a bare status code.
    if (axios.isAxiosError(e) && e.response?.data?.error) throw new Error(e.response.data.error)
    throw e
  }
}

export async function openWorkItemFolder(folder: string): Promise<void> {
  await apiClient.post(`/api/files/workitems/${encodeURIComponent(folder)}/open`)
}
