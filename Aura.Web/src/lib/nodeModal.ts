// The one way a node is opened over the current page: the 'node' search param, so back closes it and the URL can be shared.
import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

const PARAM = 'node'

/** History state: how many entries back the page was without a node open. Unknown after following a shared link. */
type ModalState = { modalDepth?: number }

export function useNodeModal() {
  const { pathname, search, state } = useLocation()
  const navigate = useNavigate()
  const openKey = new URLSearchParams(search).get(PARAM) ?? undefined
  const depth = (state as ModalState | null)?.modalDepth

  /** Props for a <Link> that opens the node over the current page. */
  const linkTo = useCallback((key: string) => {
    const params = new URLSearchParams(search)
    params.set(PARAM, key)
    const modalDepth = openKey === undefined ? 1 : depth === undefined ? undefined : depth + 1
    return {
      to: { pathname, search: `?${params}` },
      state: { modalDepth } satisfies ModalState,
      replace: openKey === key,
      preventScrollReset: true,
    }
  }, [pathname, search, openKey, depth])

  const open = useCallback((key: string) => {
    const { to, ...options } = linkTo(key)
    navigate(to, options)
  }, [linkTo, navigate])

  const close = useCallback(() => {
    if (depth !== undefined) { navigate(-depth); return }
    const params = new URLSearchParams(search)
    params.delete(PARAM)
    navigate({ pathname, search: params.toString() }, { replace: true, preventScrollReset: true })
  }, [depth, pathname, search, navigate])

  return { openKey, linkTo, open, close }
}
