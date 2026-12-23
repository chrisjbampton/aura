// The icon that says what sort of thing an artifact opens as.
import { AppWindow, ExternalLink, FileText, Image, LayoutGrid } from 'lucide-react'
import type { ArtifactTarget } from '@/lib/artifacts'

export function ArtifactIcon({ how, kind, className }: { how: ArtifactTarget['how']; kind: string; className?: string }) {
  // An HTML page is a report to look through, or a sheet of pictures to compare.
  const Icon = how === 'web' ? ExternalLink
    : how === 'image' ? Image
    : how === 'html' ? (kind === 'contact-sheet' ? LayoutGrid : AppWindow)
    : FileText
  return <Icon size={16} className={className} />
}
