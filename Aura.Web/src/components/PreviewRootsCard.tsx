import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { saveSettings } from '@/api/settings'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'

/** The folders whose documents and images the web UI may preview. */
export function PreviewRootsCard({ roots, example }: { roots?: string[]; example: string }) {
  const qc = useQueryClient()
  const saved = roots?.join('\n')
  const [text, setText] = useState('')
  useEffect(() => { if (saved !== undefined) setText(saved) }, [saved])

  const save = useMutation({
    mutationFn: () => saveSettings({ previewRoots: text.split('\n').map((l) => l.trim()).filter(Boolean) }),
    onSuccess: (next) => {
      qc.setQueryData(['settings'], next)
      qc.invalidateQueries({ queryKey: ['preview'] })
    },
  })

  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Document preview</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Markdown and image artifacts under these folders can be opened in the browser, read-only. Nothing else on this
          machine can. One full path per line; leave empty to turn previews off.
        </p>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
          <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder={example} className="font-mono text-xs" />
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save folders'}</Button>
            {save.isSuccess && <span className="text-sm text-muted-foreground">Saved.</span>}
            {save.error && <span className="text-sm text-destructive">{(save.error as Error).message}</span>}
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
