import axios from 'axios'
import { apiClient, API_BASE } from './client'

/** URL of a document under an allowed root, for <img src> and links. */
export function previewUrl(path: string): string {
  return `${API_BASE}/api/preview?path=${encodeURIComponent(path)}`
}

/** URL of an HTML report under an allowed root. The server serves it sandboxed. */
export function htmlPreviewUrl(path: string): string {
  return `${API_BASE}/api/preview/html?path=${encodeURIComponent(path)}`
}

export async function getPreviewText(path: string): Promise<string> {
  try {
    const { data } = await apiClient.get<string>('/api/preview', { params: { path }, responseType: 'text' })
    return data
  } catch (e) {
    // responseType 'text' leaves the {error} body unparsed.
    if (axios.isAxiosError(e) && typeof e.response?.data === 'string') {
      try { throw new Error((JSON.parse(e.response.data) as { error: string }).error) } catch (parsed) {
        if (parsed instanceof SyntaxError) throw e
        throw parsed
      }
    }
    throw e
  }
}
