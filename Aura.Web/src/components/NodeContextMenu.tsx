import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRight } from 'lucide-react'
import { listVocab, updateNode } from '../api/nodes'
import type { NodeSummary } from '../types/nodes'
import { NewNodeDialog } from '@/components/NewNodeDialog'
import { useDonePrompt } from '@/components/DescendantsDialog'
import { cn } from '@/lib/utils'

const SNOOZES = [
  { label: '1 day', days: 1 },
  { label: '3 days', days: 3 },
  { label: '1 week', days: 7 },
]

type Target = Pick<NodeSummary, 'key' | 'type' | 'status' | 'snoozed'>

function Item({ onClick, children, active }: { onClick?: () => void; children: React.ReactNode; active?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn('flex w-full items-center justify-between gap-6 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent', active && 'font-semibold')}
    >
      {children}
    </button>
  )
}

function Submenu({ label, children }: { label: string; children: React.ReactNode }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const [flip, setFlip] = useState({ up: false, left: false })

  // Measured on hover (the hidden panel still has its size), so the panel opens in whichever direction fits.
  const place = () => {
    const wrap = wrapRef.current?.getBoundingClientRect()
    const panel = panelRef.current
    if (!wrap || !panel) return
    setFlip({
      up: wrap.top + panel.offsetHeight > window.innerHeight - 8,
      left: wrap.right + panel.offsetWidth > window.innerWidth - 8,
    })
  }

  return (
    <div ref={wrapRef} className="group relative" onMouseEnter={place}>
      <Item><span>{label}</span><ChevronRight size={14} /></Item>
      <div
        ref={panelRef}
        className={cn(
          'invisible absolute z-50 min-w-40 rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-md group-hover:visible',
          flip.up ? 'bottom-0' : 'top-0',
          flip.left ? 'right-full -mr-1' : 'left-full -ml-1',
        )}
      >
        {children}
      </div>
    </div>
  )
}

/**
 * Right-click menu for a node row: New child…, Change type ▸, Set status ▸ and Snooze ▸.
 * Spread `onContextMenu(node)` onto a row and render `menu` once anywhere in the page.
 */
export function useNodeContextMenu() {
  const qc = useQueryClient()
  const [state, setState] = useState<{ x: number; y: number; node: Target } | null>(null)
  const [newChildOf, setNewChildOf] = useState<string | null>(null)
  const lastParent = useRef<string>()
  const ref = useRef<HTMLDivElement>(null)
  const { data: vocab } = useQuery({ queryKey: ['vocab'], queryFn: listVocab, staleTime: 5 * 60_000 })

  const donePrompt = useDonePrompt()
  const close = useCallback(() => setState(null), [])
  const update = useMutation({
    mutationFn: (v: { key: string; body: Parameters<typeof updateNode>[1] }) => updateNode(v.key, v.body),
    onSettled: () => qc.invalidateQueries(),
  })

  useEffect(() => {
    if (!state) return
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) close() }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('scroll', close, true)
    window.addEventListener('blur', close)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('blur', close)
    }
  }, [state, close])

  const onContextMenu = (node: Target) => (e: React.MouseEvent) => {
    e.preventDefault()
    setState({ x: e.clientX, y: e.clientY, node })
  }

  const run = (body: Parameters<typeof updateNode>[1]) => {
    if (state) update.mutate({ key: state.node.key, body }, { onSuccess: () => donePrompt.offer(state.node.key, body.status) })
    close()
  }

  const statuses = (vocab?.statuses ?? []).filter((s) => !s.appliesTo || s.appliesTo === state?.node.type)

  const menu = state && createPortal(
    <div
      ref={ref}
      // Keep the menu on screen: flip left/up when near the right/bottom edge.
      style={{
        left: Math.min(state.x, window.innerWidth - 180),
        top: Math.min(state.y, window.innerHeight - 150),
      }}
      className="fixed z-50 min-w-44 rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-md"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="px-2 py-1 font-mono text-xs text-muted-foreground">{state.node.key}</div>
      <Item onClick={() => { lastParent.current = state.node.key; setNewChildOf(state.node.key); close() }}>New child…</Item>
      <div className="my-1 h-px bg-border" />
      <Submenu label="Change type">
        {(vocab?.types ?? []).map((t) => (
          <Item key={t.value} active={t.value === state.node.type} onClick={() => state.node.type !== t.value && run({ type: t.value })}>{t.value}</Item>
        ))}
      </Submenu>
      <Submenu label="Set status">
        {statuses.map((s) => (
          <Item key={s.value} active={s.value === state.node.status} onClick={() => run({ status: s.value })}>{s.value}</Item>
        ))}
      </Submenu>
      <Submenu label="Snooze">
        {SNOOZES.map((s) => <Item key={s.days} onClick={() => run({ snoozeDays: s.days })}>{s.label}</Item>)}
        {state.node.snoozed && <Item onClick={() => run({ unsnooze: true })}>Unsnooze</Item>}
      </Submenu>
    </div>,
    document.body,
  )

  // Kept separate from the menu state: the menu closes as soon as the dialog opens.
  const dialog = (
    <NewNodeDialog
      open={newChildOf !== null}
      onOpenChange={(o) => { if (!o) setNewChildOf(null) }}
      parentKey={newChildOf ?? lastParent.current}
    />
  )

  return { onContextMenu, menu: <>{menu}{dialog}{donePrompt.dialog}</>, error: update.error as Error | null }
}
