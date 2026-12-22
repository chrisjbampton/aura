import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { getWorkItemFileUrl } from '../api/files'
import { SandboxedFrame } from '@/components/SandboxedFrame'

interface ReportViewerProps {
  folder: string
}

export function ReportViewer({ folder }: ReportViewerProps) {
  const [open, setOpen] = useState(false)
  const url = getWorkItemFileUrl(folder, 'report.html')

  return (
    <div>
      <Button
        variant={open ? 'default' : 'outline'}
        size="sm"
        onClick={() => setOpen((v) => !v)}
      >
        {open ? 'Hide Report' : '📊 View Report'}
      </Button>
      {open && (
        <div className="mt-3 border rounded-md overflow-hidden">
          <div className="px-3 py-1.5 border-b bg-muted/40 flex items-center gap-2">
            <span className="text-xs text-muted-foreground truncate flex-1">{folder}/report.html</span>
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="text-xs text-blue-600 dark:text-blue-400 hover:underline shrink-0"
            >
              Open in new tab ↗
            </a>
          </div>
          <SandboxedFrame
            src={url}
            className="w-full border-0"
            style={{ height: '60vh' }}
            title={`${folder} report`}
          />
        </div>
      )}
    </div>
  )
}
