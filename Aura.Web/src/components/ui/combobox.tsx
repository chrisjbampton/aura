import { useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

/**
 * Free-text input with a dropdown of suggestions. The list shows every option when opened and narrows
 * as you type; any typed value is accepted, so it works for open vocabularies.
 */
export function Combobox({ value, onChange, options, placeholder, className, autoFocus }: {
  value: string
  onChange: (value: string) => void
  options: string[]
  placeholder?: string
  className?: string
  autoFocus?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState(false) // only filter once the user has typed since opening
  const [active, setActive] = useState(-1)
  const wrapRef = useRef<HTMLDivElement>(null)

  const q = value.trim().toLowerCase()
  const shown = typed && q ? options.filter((o) => o.toLowerCase().includes(q)) : options

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (!wrapRef.current?.contains(e.target as Node)) setOpen(false) }
    window.addEventListener('mousedown', onDown)
    return () => window.removeEventListener('mousedown', onDown)
  }, [open])

  const show = () => { setTyped(false); setActive(-1); setOpen(true) }
  const pick = (o: string) => { onChange(o); setOpen(false) }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) return show()
      if (!shown.length) return
      setActive((a) => (e.key === 'ArrowDown' ? (a + 1) % shown.length : (a <= 0 ? shown.length : a) - 1))
    } else if (e.key === 'Enter' && open && active >= 0 && shown[active]) {
      e.preventDefault()
      pick(shown[active])
    } else if (e.key === 'Escape' && open) {
      e.stopPropagation() // close the list, not the surrounding dialog
      setOpen(false)
    }
  }

  return (
    <div ref={wrapRef} className={cn('relative', className)}>
      <Input
        value={value}
        placeholder={placeholder}
        autoFocus={autoFocus}
        autoComplete="off"
        className="pr-8"
        onChange={(e) => { onChange(e.target.value); setTyped(true); setActive(-1); setOpen(true) }}
        onFocus={show}
        onClick={() => !open && show()}
        onKeyDown={onKeyDown}
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label="Show options"
        className="absolute inset-y-0 right-0 flex w-8 items-center justify-center text-muted-foreground hover:text-foreground"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => (open ? setOpen(false) : show())}
      >
        <ChevronDown size={14} />
      </button>
      {open && shown.length > 0 && (
        <div className="absolute left-0 top-full z-50 mt-1 w-full min-w-36 rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-md">
          {shown.map((o, i) => (
            <button
              key={o}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(o)}
              onMouseEnter={() => setActive(i)}
              className={cn('block w-full rounded-sm px-2 py-1.5 text-left text-sm', i === active && 'bg-accent', o === value && 'font-semibold')}
            >
              {o}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
