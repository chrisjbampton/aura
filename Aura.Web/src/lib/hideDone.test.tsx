// Hiding done work takes closed subtrees off the chart and the list; a working agent is marked as such.
import { describe, expect, it } from 'vitest'
import { OrgChart } from '@/components/orgchart/OrgChart'
import { markup } from '@/test/render'
import { model, node } from '@/test/tree'
import { withoutClosed } from './hideDone'

const run = model([
  node('N-1', { status: 'Done' }, [node('N-2')]),
  node('N-3', {}, [
    node('N-4', { status: 'Failed' }),
    node('A-1', { type: 'agent', status: 'Done' }),
    node('A-2', { type: 'agent', status: 'InProgress' }),
  ]),
])

describe('hide done', () => {
  it('drops closed items with everything under them, and closed agents', () => {
    const shown = withoutClosed(run)
    expect(shown.items.map((i) => i.node.key)).toEqual(['N-3'])
    expect(shown.agents.map((a) => a.node.key)).toEqual(['A-2'])
    const chart = markup(<OrgChart model={shown} />)
    expect(chart).toContain('N-3')
    for (const gone of ['N-1', 'N-2', 'N-4', 'A-1']) expect(chart).not.toContain(`Title of ${gone}`)
  })

  it('keeps a running agent under closed work, with its place dimmed and open', () => {
    const shown = withoutClosed(model([
      node('N-1', { status: 'Done' }, [
        node('N-2', { status: 'Done' }),
        node('A-1', { type: 'agent', status: 'InProgress' }),
      ]),
    ]))
    expect(shown.items.map((i) => i.node.key)).toEqual(['N-1'])
    expect(shown.agents.map((a) => a.node.key)).toEqual(['A-1'])
    const chart = markup(<OrgChart model={shown} />)
    expect(chart).toContain('Title of A-1')
    expect(chart).toContain('opacity-60')
    expect(chart).not.toContain('Title of N-2')
  })

  it('marks only a running agent to be animated', () => {
    const chart = markup(<OrgChart model={run} />)
    expect(chart.match(/agent-running/g)).toHaveLength(1)
  })
})
