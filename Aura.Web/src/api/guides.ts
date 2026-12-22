// Responsibility: client for the built-in guides API (/api/guides).
import { apiClient } from './client'

export interface GuideInfo {
  slug: string
  title: string
  summary: string
}

export interface Guide extends GuideInfo {
  markdown: string
}

export async function listGuides(): Promise<GuideInfo[]> {
  const { data } = await apiClient.get<GuideInfo[]>('/api/guides')
  return data
}

export async function getGuide(slug: string): Promise<Guide> {
  const { data } = await apiClient.get<Guide>(`/api/guides/${encodeURIComponent(slug)}`)
  return data
}
