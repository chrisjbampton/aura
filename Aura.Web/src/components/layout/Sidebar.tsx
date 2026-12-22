import { NavLink } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { cn } from '@/lib/utils'
import { listNodes } from '@/api/nodes'
import { isForUser } from '@/lib/attention'
import { useTheme, type Theme } from '@/lib/theme'

export function Sidebar() {
  const { theme, setTheme } = useTheme()
  const { data: escalated } = useQuery({
    queryKey: ['escalated'],
    queryFn: () => listNodes({ status: 'Escalated', limit: 1000 }),
    refetchInterval: 60_000,
  })

  const escalationCount = escalated?.nodes.filter(isForUser).length ?? 0

  const navLinks = [
    { to: '/', label: 'Overview', end: true, badge: escalationCount > 0 ? escalationCount : null },
    { to: '/nodes', label: 'Nodes', end: false, badge: null },
    { to: '/hierarchy', label: 'Hierarchy', end: false, badge: null },
    { to: '/agentic', label: 'Agentic work', end: false, badge: null },
    { to: '/agents', label: 'Agents', end: false, badge: null },
    { to: '/docs', label: 'Docs', end: false, badge: null },
    { to: '/guides', label: 'Guides', end: false, badge: null },
    { to: '/vocab', label: 'Vocabulary', end: false, badge: null },
    { to: '/settings', label: 'Settings', end: false, badge: null },
  ]

  return (
    <aside className="w-52 shrink-0 border-r border-border bg-card flex flex-col h-screen sticky top-0">
      <div className="px-4 py-5 border-b border-border">
        <span className="font-semibold text-sm tracking-wide text-foreground">AURA</span>
      </div>
      <nav className="flex flex-col gap-1 p-2 flex-1 overflow-y-auto">
        {navLinks.map(({ to, label, end, badge }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                'rounded-md px-3 py-2 text-sm font-medium transition-colors flex items-center justify-between',
                isActive
                  ? 'bg-accent text-accent-foreground'
                  : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
              )
            }
          >
            <span>{label}</span>
            {badge !== null && (
              <span className="ml-2 text-xs bg-orange-500 text-white rounded-full px-1.5 py-0.5 leading-none">
                {badge}
              </span>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-border p-3">
        <label className="block text-xs text-muted-foreground">
          Theme
          <select
            value={theme}
            onChange={(e) => setTheme(e.target.value as Theme)}
            className="mt-1 flex h-8 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground"
          >
            <option value="system">System</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </label>
      </div>
    </aside>
  )
}
