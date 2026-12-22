// The switch that leaves finished work out of a run's chart and list, saying how much it is leaving out.
export function HideDoneToggle({ checked, onChange, hidden }: {
  checked: boolean
  onChange: (checked: boolean) => void
  /** Work items currently left out. */
  hidden: number
}) {
  return (
    <label className="flex cursor-pointer items-center gap-1.5 text-sm text-muted-foreground">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      Hide done{checked && hidden > 0 && ` (${hidden} hidden)`}
    </label>
  )
}
