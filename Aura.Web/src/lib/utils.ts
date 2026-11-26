import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

function parseUtc(iso: string): Date {
  const utc = iso.endsWith('Z') || iso.includes('+') ? iso : iso + 'Z'
  return new Date(utc)
}

// "29 Jun 14:05" — used in tables/lists
export function fmtDate(iso: string): string {
  const d = parseUtc(iso)
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) + ' ' +
    d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
}

// "29 Jun 2026, 14:05" — used in detail views
export function fmtDateLong(iso: string): string {
  return parseUtc(iso).toLocaleString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  })
}

export function nodeHref(key: string): string {
  return `/nodes/${encodeURIComponent(key)}`
}
