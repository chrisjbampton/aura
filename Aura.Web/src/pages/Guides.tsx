// Responsibility: the Guides page: the guides built into Aura, listed on the left, the chosen one shown as Markdown.
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { getGuide, listGuides } from '../api/guides'
import { Markdown } from '@/components/Markdown'
import { cn } from '@/lib/utils'

export function Guides() {
  const { slug } = useParams()
  const { data: guides, isLoading, error } = useQuery({ queryKey: ['guides'], queryFn: listGuides, staleTime: Infinity })
  const current = slug ?? guides?.[0]?.slug
  const { data: guide, error: guideError } = useQuery({
    queryKey: ['guide', current],
    queryFn: () => getGuide(current!),
    enabled: !!current,
    staleTime: Infinity,
  })

  if (isLoading) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>
  if (error) return <div className="p-6 text-sm text-destructive">Could not load the guides.</div>
  if (!guides?.length) return <div className="p-6 text-sm text-muted-foreground">No guides are built into this Aura.</div>

  return (
    <div className="flex gap-6 p-6">
      <nav className="w-64 shrink-0 flex flex-col gap-1">
        <h1 className="text-lg font-semibold mb-2">Guides</h1>
        {guides.map(g => (
          <Link
            key={g.slug}
            to={`/guides/${g.slug}`}
            className={cn('rounded-md px-3 py-2 text-sm hover:bg-accent',
              g.slug === current && 'bg-accent font-medium')}
          >
            <div>{g.title}</div>
            <div className="text-xs text-muted-foreground font-normal">{g.summary}</div>
          </Link>
        ))}
      </nav>
      <article className="flex-1 min-w-0 max-w-4xl">
        {guideError && <div className="text-sm text-destructive">No guide called “{current}”.</div>}
        {guide && <Markdown>{guide.markdown}</Markdown>}
      </article>
    </div>
  )
}
