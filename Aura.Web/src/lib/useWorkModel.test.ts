// The work tree is read again often enough that nodes added and removed during a run appear and disappear.
import { QueryClient, QueryObserver } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getWorkTree } from '@/api/nodes'
import { node, tree } from '@/test/tree'
import { POLL_IDLE_MS, POLL_RUNNING_MS } from './agents'
import { workTreeQuery } from './useWorkModel'
import type { NodeTree } from '@/types/nodes'

// react-query does not poll where there is no window, and decides that when it is loaded.
vi.hoisted(() => { Object.assign(globalThis, { window: {} }) })

vi.mock('@/api/nodes', () => ({ getWorkTree: vi.fn(), listVocab: vi.fn() }))
const serve = (next: NodeTree) => vi.mocked(getWorkTree).mockResolvedValue(next)

let stop: () => void
const watch = async (first: NodeTree) => {
  serve(first)
  const observer = new QueryObserver(new QueryClient(), workTreeQuery('RUN'))
  stop = observer.subscribe(() => {})
  await vi.advanceTimersByTimeAsync(0)
  return () => observer.getCurrentResult().data!.children.map((c) => c.key)
}

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-01-01T12:00:00Z')) })
afterEach(() => { stop(); vi.useRealTimers(); vi.clearAllMocks() })

describe('work tree polling', () => {
  it('shows a new child and drops a removed one quickly while an item is in progress with no agent running', async () => {
    const busy = node('N-1', { status: 'InProgress' })
    const keys = await watch(tree([busy]))

    serve(tree([busy, node('N-2')]))
    await vi.advanceTimersByTimeAsync(POLL_RUNNING_MS)
    expect(keys()).toEqual(['N-1', 'N-2'])

    serve(tree([busy]))
    await vi.advanceTimersByTimeAsync(POLL_RUNNING_MS)
    expect(keys()).toEqual(['N-1'])
  })

  it('polls quickly while the orchestrator is heard from, with nothing in progress', async () => {
    const root = { properties: { orchestratorSeenAt: '2026-01-01T11:58:00Z' } }
    const keys = await watch(tree([], root))
    serve(tree([node('N-1')], root))
    await vi.advanceTimersByTimeAsync(POLL_RUNNING_MS)
    expect(keys()).toEqual(['N-1'])
  })

  it('polls slowly when nothing is going on', async () => {
    const keys = await watch(tree([node('N-1')]))
    serve(tree([]))
    await vi.advanceTimersByTimeAsync(POLL_RUNNING_MS)
    expect(keys()).toEqual(['N-1'])
    await vi.advanceTimersByTimeAsync(POLL_IDLE_MS)
    expect(keys()).toEqual([])
  })
})
