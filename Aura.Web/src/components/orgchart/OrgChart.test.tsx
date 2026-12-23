// A node's artifacts hang under it on the org chart.
import { describe, expect, it } from 'vitest'
import { OrgChart } from '@/components/orgchart/OrgChart'
import { markup } from '@/test/render'
import { model, node } from '@/test/tree'
import type { EdgePeer } from '@/types/nodes'

const linked = (key: string, title: string, url: string) =>
  ({ type: 'links', nodeType: 'doc', key, title, properties: { url } }) as unknown as EdgePeer

describe('artifacts on the org chart', () => {
  it('shows one panel for each, and counts them on a closed node instead', () => {
    const open = node('N-1')
    open.edges.out.push(linked('D-1', 'Design note', 'https://example.test/design'))
    const closed = node('N-2', { status: 'Done' })
    closed.edges.out.push(linked('D-2', 'Gate report', 'https://example.test/gate'))

    const chart = markup(<OrgChart model={model([open, closed])} />)

    expect(chart).toContain('Design note')
    expect(chart).toContain('href="https://example.test/design"')
    expect(chart).not.toContain('Gate report')
    expect(chart).toContain('Expand N-2')
  })
})
