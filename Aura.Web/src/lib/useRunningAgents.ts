import { useQuery } from '@tanstack/react-query'
import { listRunningAgents } from '@/api/nodes'
import { POLL_IDLE_MS, POLL_RUNNING_MS } from './agents'

/** Every running agent, shared by whoever asks, kept fresh: quickly while there are any. */
export function useRunningAgents() {
  return useQuery({
    queryKey: ['agents'],
    queryFn: listRunningAgents,
    staleTime: 0,
    refetchInterval: (query) => query.state.data?.count ? POLL_RUNNING_MS : POLL_IDLE_MS,
  })
}
