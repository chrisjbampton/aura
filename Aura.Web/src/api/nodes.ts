import axios from 'axios'
import { apiClient } from './client'
import { getSettings } from './settings'
import type {
  Counts, ListParams, NodeDetail, NodeFull, NodeList, NodeTree, UpdateBody, Vocab, WriteResult, AnswerBody, Resume, AuthoredEvent, EffectiveContext } from '../types/nodes'

/** The name set on the Settings page, read at the time of writing so that a change takes effect at once. */
const currentUser = async () => (await getSettings()).userName ?? 'user'

/** Turns an API error body ({error}) into a thrown Error so react-query surfaces it. */
function fail(e: unknown): never {
  if (axios.isAxiosError(e)) {
    const body = e.response?.data as WriteResult | undefined
    const err = new Error(body?.error ?? e.message) as Error & { conflict?: boolean }
    err.conflict = e.response?.status === 409
    throw err
  }
  throw e
}

const enc = encodeURIComponent

export async function listNodes(params: ListParams = {}): Promise<NodeList> {
  const { data } = await apiClient.get<NodeList>('/api/nodes', { params }).catch(fail)
  return data
}

/** Every running agent, with the work it is on and the last thing it said. */
export async function listRunningAgents(): Promise<NodeList<NodeFull>> {
  const params: ListParams = { type: 'agent', status: 'InProgress', full: true, ancestors: true, authoredEvent: true, limit: 1000 }
  const { data } = await apiClient.get<NodeList<NodeFull>>('/api/nodes', { params }).catch(fail)
  return data
}

/** Everything under a node, closed items included, in one request. */
export async function getWorkTree(key: string): Promise<NodeTree> {
  const params = { depth: 10, includeClosed: true, full: true, edges: true, lastEvent: true, authoredEvent: true, limit: 5000 }
  const { data } = await apiClient.get<NodeTree>(`/api/nodes/${enc(key)}/tree`, { params }).catch(fail)
  return data
}

export async function getNode(key: string): Promise<NodeDetail> {
  const { data } = await apiClient.get<NodeDetail>(`/api/nodes/${enc(key)}`, { params: { eventLimit: 100 } }).catch(fail)
  return data
}

/** A server older than this UI answers an unknown API path with the app's own page. */
function expect<T>(data: T, ok: boolean): T {
  if (!ok) throw new Error('The Aura server does not provide this yet: restart it on the current version.')
  return data
}

export async function getContext(key: string, role?: string): Promise<EffectiveContext> {
  const { data } = await apiClient.get<EffectiveContext>(`/api/nodes/${enc(key)}/context`, { params: role ? { role } : undefined }).catch(fail)
  // A server from before inputs, or before team profiles, leaves those lists out.
  return { ...expect(data, Array.isArray(data.sections)), inputs: data.inputs ?? [], instructions: data.instructions ?? [], roles: data.roles ?? [] }
}

export async function listAuthoredEvents(key: string): Promise<{ count: number; truncated?: boolean; events: AuthoredEvent[] }> {
  const { data } = await apiClient.get<{ count: number; truncated?: boolean; events: AuthoredEvent[] }>(`/api/nodes/${enc(key)}/authored`).catch(fail)
  return expect(data, Array.isArray(data.events))
}

export async function answerNode(key: string, body: AnswerBody): Promise<void> {
  await apiClient.post(`/api/nodes/${enc(key)}/answer`, body).catch(fail)
}

/** With dryRun, only says what resuming would run. */
export async function resumeOrchestrator(key: string, dryRun: boolean): Promise<Resume> {
  const { data } = await apiClient.post<Resume>(`/api/nodes/${enc(key)}/resume`, { dryRun }).catch(fail)
  return expect(data, Array.isArray(data.problems))
}

export async function updateNode(key: string, body: UpdateBody): Promise<WriteResult> {
  const { data } = await apiClient.put<WriteResult>(`/api/nodes/${enc(key)}`, { author: await currentUser(), silent: true, ...body }).catch(fail)
  return data
}

export async function createNode(body: {
  type: string; title: string; key?: string; status?: string; priority?: number; parentKey?: string
}): Promise<{ key: string; warnings?: string[]; existing?: boolean }> {
  const { data } = await apiClient.post('/api/nodes', { author: await currentUser(), silent: true, ...body }).catch(fail)
  return data
}

export async function deleteNode(key: string): Promise<void> {
  await apiClient.delete(`/api/nodes/${enc(key)}`).catch(fail)
}

export async function addEvent(key: string, text: string): Promise<void> {
  await apiClient.post(`/api/nodes/${enc(key)}/events`, { text, author: await currentUser(), silent: true }).catch(fail)
}

export async function addLink(key: string, body: { type: string; title: string; url?: string }): Promise<void> {
  await apiClient.post(`/api/nodes/${enc(key)}/links`, { author: await currentUser(), ...body }).catch(fail)
}

export async function addEdge(key: string, type: string, target: string): Promise<WriteResult> {
  const { data } = await apiClient.post<WriteResult>(`/api/nodes/${enc(key)}/edges`, { type, target, createdBy: await currentUser() }).catch(fail)
  return data
}

export async function removeEdge(key: string, type: string, target: string): Promise<void> {
  await apiClient.delete(`/api/nodes/${enc(key)}/edges`, { params: { type, target } }).catch(fail)
}

export async function moveNode(key: string, parentKey: string | null, beforeKey: string | null): Promise<void> {
  await apiClient.post(`/api/nodes/${enc(key)}/move`, { parentKey, beforeKey, by: 'ui' }).catch(fail)
}

export async function getCounts(): Promise<Counts> {
  const { data } = await apiClient.get<Counts>('/api/nodes/counts').catch(fail)
  return data
}

export async function listVocab(): Promise<Vocab> {
  const { data } = await apiClient.get<Vocab>('/api/vocab').catch(fail)
  return data
}

export async function defineValue(body: {
  kind: string; value: string; appliesTo?: string; description?: string; closed?: boolean
}): Promise<void> {
  await apiClient.post('/api/vocab', body).catch(fail)
}

export async function removeValue(kind: string, value: string, appliesTo?: string): Promise<void> {
  await apiClient.delete('/api/vocab', { params: { kind, value, appliesTo } }).catch(fail)
}

export type EdgeRow = { type: string; from: string; to: string; rank: number }

/** Every edge of every relation type, as key pairs. */
export async function listEdges(): Promise<EdgeRow[]> {
  const { data } = await apiClient.get<{ edges: EdgeRow[] }>('/api/edges').catch(fail)
  return data.edges
}
