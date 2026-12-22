// Sorting proposals writes the right calls, and closing over unsorted ones warns.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { addEdge, moveNode, updateNode } from '@/api/nodes'
import { ProposalsCard } from '@/components/proposals/ProposalsCard'
import { UnsortedWarning } from '@/components/proposals/UnsortedWarning'
import { markup } from '@/test/render'
import { CLOSED, model, node, tree } from '@/test/tree'
import type { NodeSummary, Vocab } from '@/types/nodes'
import { acceptProposal, destinations, duplicates, mergedStatus, mergeProposal, rejectedStatus, rejectProposal } from './proposals'
import { openDescendants, splitUnsorted } from './unsorted'

vi.mock('@/api/nodes', () => ({ addEdge: vi.fn(), moveNode: vi.fn(), updateNode: vi.fn(), listVocab: vi.fn() }))

const vocab = (...extra: string[]): Vocab => ({
  types: [], relations: [],
  statuses: ['Done', 'Failed', ...extra].map((value) => ({ value, closed: true })),
})

const proposal = node('P-1', { status: 'Proposed' }, [node('P-2')])
const run = model([node('N-1', {}, [proposal]), node('N-2', { status: 'Done' })])

beforeEach(() => vi.clearAllMocks())

describe('sorting a proposal', () => {
  it('accepts by moving it, then setting it Pending with a note', async () => {
    await acceptProposal('P-1', 'N-1', 'needed for release')
    expect(moveNode).toHaveBeenCalledWith('P-1', 'N-1', null)
    expect(updateNode).toHaveBeenCalledWith('P-1', { status: 'Pending', note: 'Accepted proposal under N-1: needed for release' })
  })

  it('accepts where it is when no new parent is chosen', async () => {
    await acceptProposal('P-1', '', '')
    expect(moveNode).not.toHaveBeenCalled()
    expect(updateNode).toHaveBeenCalledWith('P-1', { status: 'Pending', note: 'Accepted proposal' })
  })

  it('merges by relating it to the duplicate and closing it', async () => {
    await mergeProposal('P-1', 'N-2', 'Done', '')
    expect(addEdge).toHaveBeenCalledWith('P-1', 'related', 'N-2')
    expect(updateNode).toHaveBeenCalledWith('P-1', { status: 'Done', note: 'Merged proposal into N-2' })
  })

  it('rejects only with a reason', async () => {
    await expect(rejectProposal('P-1', 'Failed', '  ')).rejects.toThrow('why')
    expect(updateNode).not.toHaveBeenCalled()
    await rejectProposal('P-1', 'Failed', 'out of scope')
    expect(updateNode).toHaveBeenCalledWith('P-1', { status: 'Failed', note: 'Rejected proposal: out of scope' })
  })

  it('closes with a status the vocabulary has', () => {
    const listed = vocab()
    listed.statuses.push({ value: 'Merged', closed: true, appliesTo: 'pr' }, { value: 'Abandoned', closed: true, appliesTo: 'pr' })
    expect([rejectedStatus(listed, 'task'), mergedStatus(listed, 'task')]).toEqual(['Abandoned', 'Merged'])
    expect([rejectedStatus(vocab(), 'task'), mergedStatus(vocab(), 'task')]).toEqual(['Done', 'Done'])
  })

  it('offers open accepted work as destinations, and any other work as the duplicate', () => {
    expect(destinations(run, proposal).map((c) => c.node.key)).toEqual(['RUN', 'N-1'])
    expect(duplicates(run, proposal).map((c) => c.node.key)).toEqual(['N-1', 'N-2'])
  })

  it('lists the proposals with their actions', () => {
    const html = markup(<ProposalsCard model={run} />)
    expect(html).toContain('Proposals (1)')
    for (const action of ['Accept P-1', 'Merge P-1', 'Reject P-1']) expect(html).toContain(action)
  })
})

describe('closing over unsorted proposals', () => {
  const summary = (key: string, status: string) => ({ key, status, title: `Title of ${key}` }) as NodeSummary

  it('lists them apart from the work that can be closed in bulk', () => {
    const { open, unsorted } = splitUnsorted([summary('N-1', 'Pending'), summary('P-1', 'Proposed')])
    expect(open.map((n) => n.key)).toEqual(['N-1'])
    const html = markup(<UnsortedWarning items={unsorted} />)
    expect(html).toContain('1 proposal has not been sorted')
    expect(html).toContain('Title of P-1')
  })

  it('finds open work at any depth, below closed work too', () => {
    const found = openDescendants(tree([node('N-1', { status: 'Done' }, [node('P-1', { status: 'Proposed' })]), node('N-2')]), CLOSED)
    expect(found.map((n) => n.key)).toEqual(['P-1', 'N-2'])
  })

  it('says nothing when there are none', () => {
    expect(markup(<UnsortedWarning items={[]} />)).toBe('')
  })
})
