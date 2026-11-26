import axios from 'axios'

// Same-origin by default: the UI is served by the API, so relative URLs work on any host and port.
// VITE_API_BASE_URL is only for pointing a separately hosted UI at an API.
export const API_BASE = import.meta.env.VITE_API_BASE_URL ?? ''

export const apiClient = axios.create({
  baseURL: API_BASE,
  headers: {
    'Content-Type': 'application/json',
  },
})
