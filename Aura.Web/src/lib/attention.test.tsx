// Only what is tagged 'user' waits on the person.
import { describe, expect, it } from 'vitest'
import { OrgChart } from '@/components/orgchart/OrgChart'
import { markup } from '@/test/render'
import { model, node } from '@/test/tree'
import { isForUser } from './attention'
import { waitingOnYou } from './workstream'

const waiting = (tags?: string, status = 'Waiting') => model([node('N-1', { tags, status })])

describe('waiting on you', () => {
  it('leaves an agent gate out, but still draws it as a gate with no buttons', () => {
    const run = waiting('gate')
    expect(waitingOnYou(run)).toEqual([])
    const chart = markup(<OrgChart model={run} />)
    expect(chart).toContain('gate</span>')
    expect(chart).not.toMatch(/>(Review|Answer|Approve)</)
  })

  it('keeps orange for what is the person\'s', () => {
    expect(markup(<OrgChart model={waiting('gate')} />)).not.toContain('orange')
    expect(markup(<OrgChart model={waiting('gate', 'Escalated')} />)).not.toContain('orange')
    expect(markup(<OrgChart model={waiting('gate,user')} />)).toContain('border-orange-500')
  })

  it('offers approval of a gate tagged user, whatever the case of the tag', () => {
    const run = waiting('gate, User')
    expect(waitingOnYou(run).map((a) => a.kind)).toEqual(['gate'])
    expect(markup(<OrgChart model={run} />)).toContain('>Review</button>')
  })

  it('does not count a question without the user tag', () => {
    expect(waitingOnYou(waiting())).toEqual([])
    expect(waitingOnYou(waiting('agent', 'Escalated'))).toEqual([])
  })

  it('counts an escalation as the person\'s only when tagged user', () => {
    const listed = [{ tags: 'gate' }, { tags: 'a, USER' }, {}]
    expect(listed.filter(isForUser)).toEqual([{ tags: 'a, USER' }])
  })

  it('offers an answer to a question tagged user', () => {
    const run = waiting('user')
    expect(waitingOnYou(run).map((a) => a.kind)).toEqual(['question'])
    expect(markup(<OrgChart model={run} />)).toContain('>Answer</button>')
  })
})
