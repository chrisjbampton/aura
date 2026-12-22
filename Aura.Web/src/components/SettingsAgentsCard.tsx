import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { saveSettings, type AppSettings } from '@/api/settings'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useDraft } from '@/lib/useDraft'

/** Who the person is, and the command that resumes an orchestrator. */
export function SettingsAgentsCard({ settings }: { settings?: AppSettings }) {
  const qc = useQueryClient()
  const name = useDraft(settings?.userName ?? '')
  const command = useDraft(settings?.resumeCommand ?? '')
  const [saved, setSaved] = useState(false)
  const save = useMutation({
    mutationFn: () => saveSettings({
      userName: name.dirty ? name.value.trim() : undefined,
      // The default is not stored, so that it keeps following the platform.
      resumeCommand: command.dirty ? (command.value.trim() === settings?.resumeCommandDefault ? '' : command.value.trim()) : undefined,
    }),
    onSuccess: (next) => { qc.setQueryData(['settings'], next); name.discard(); command.discard(); setSaved(true) },
  })

  return (
    <Card>
      <CardHeader><CardTitle className="text-base">You and your agents</CardTitle></CardHeader>
      <CardContent>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
          <label className="block text-xs text-muted-foreground">Your name (the author of what you write here)
            <Input value={name.value} onChange={(e) => { name.set(e.target.value); setSaved(false) }} placeholder="user" />
          </label>
          <label className="block text-xs text-muted-foreground">Resume command
            <Input value={command.value} onChange={(e) => { command.set(e.target.value); setSaved(false) }}
              placeholder={settings?.resumeCommandDefault} className="font-mono" />
          </label>
          <p className="text-xs text-muted-foreground">
            <code>{'{repo}'}</code>, <code>{'{session}'}</code> and <code>{'{prompt}'}</code> are replaced with quoted values, so put no quotes around them.
            Leave it empty for the default.
          </p>
          <div className="flex items-center gap-3">
            <Button type="submit" disabled={save.isPending || (!name.dirty && !command.dirty)}>Save</Button>
            {saved && <span className="text-sm text-muted-foreground">Saved.</span>}
            {save.error && <span className="text-sm text-destructive">{(save.error as Error).message}</span>}
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
