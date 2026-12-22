import { describe, expect, it } from 'vitest'
import { teamOf } from './team'

describe('teamOf', () => {
  it('is undefined without a profile', () => {
    expect(teamOf({ properties: {} })).toBeUndefined()
    expect(teamOf({})).toBeUndefined()
  })

  it('reads roles, steps and file paths, skipping malformed entries', () => {
    const team = teamOf({ properties: { profile: {
      project: 'P', commit: 'abc', profileHash: 'h1', plugin: { version: '1.2.0' },
      roles: {
        developer: { agent: 'aura:developer', model: 'sonnet', source: 'plugin', instructions: [{ path: '/a.md', what: 'method', from: 'plugin' }, '/b.md', 7] },
        broken: { model: 'x' },
      },
      outlines: { 'system-feature': { title: 'System', steps: [{ id: 'architecture', role: 'architect' }, { id: 'g', gate: 'person', brief: 'Look.' }, { title: 'no id' }] } },
    } } })!
    expect(team.project).toBe('P')
    expect(team.pluginVersion).toBe('1.2.0')
    expect(team.roles.map((r) => r.name)).toEqual(['developer'])
    expect(team.roles[0].files).toEqual([{ path: '/a.md', what: 'method', from: 'plugin' }, { path: '/b.md' }])
    expect(team.outlines[0].steps.map((s) => s.id)).toEqual(['architecture', 'g'])
    expect(team.outlines[0].steps[1].gate).toBe('person')
  })
})
