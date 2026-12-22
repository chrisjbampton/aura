import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { EXPORT_URL, getSettings, importData, saveSettings } from '../api/settings'
import { useTheme, type Theme } from '@/lib/theme'
import { PreviewRootsCard } from '@/components/PreviewRootsCard'
import { SettingsAgentsCard } from '@/components/SettingsAgentsCard'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export function SettingsPage() {
  const qc = useQueryClient()
  const { theme, setTheme } = useTheme()
  const { data, isLoading, error } = useQuery({ queryKey: ['settings'], queryFn: getSettings })
  const [root, setRoot] = useState('')
  const [archive, setArchive] = useState('')

  // Keyed on the saved values, so saving another card does not throw away what is typed here.
  const savedRoot = data?.docs.workItemsRoot
  // Shown empty while it is just the derived default, so changing the root moves it too.
  const savedArchive = data && (data.docs.archiveIsDefault ? '' : data.docs.archiveRoot)
  useEffect(() => {
    if (savedRoot === undefined || savedArchive === undefined) return
    setRoot(savedRoot)
    setArchive(savedArchive)
  }, [savedRoot, savedArchive])

  const save = useMutation({
    mutationFn: () => saveSettings({ workItemsRoot: root.trim(), archiveRoot: archive.trim() }),
    onSuccess: (next) => {
      qc.setQueryData(['settings'], next)
      qc.invalidateQueries({ queryKey: ['workitems'] })
    },
  })

  const [importFile, setImportFile] = useState<File | null>(null)
  const doImport = useMutation({
    mutationFn: async (replace: boolean) => importData(importFile!, replace),
    onSuccess: () => { setImportFile(null); qc.invalidateQueries() },
  })
  const needsReplace = doImport.error?.message.includes('already has nodes')

  const windows = data?.runtime.platform === 'windows'
  const example = windows ? 'C:\\Users\\you\\Documents\\aura-docs' : '/Users/you/Documents/aura-docs'

  return (
    <div className="space-y-4 max-w-3xl">
      <h1 className="text-xl font-semibold">Settings</h1>
      {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {error && <p className="text-sm text-destructive">{(error as Error).message}</p>}

      <Card>
        <CardHeader><CardTitle className="text-base">Work-item docs</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            A folder with one sub-folder per work item (named after the node key, e.g. <code>PLAT-250-login-bug</code>).
            The Docs page lists and opens them, and a node's folder is moved to the archive when the node is marked Done.
            Leave it empty to turn the Docs feature off.
          </p>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
            <label className="block text-xs text-muted-foreground">Docs folder
              <Input value={root} onChange={(e) => setRoot(e.target.value)} placeholder={example} className="font-mono" />
            </label>
            {data && root.trim() && root.trim() === data.docs.workItemsRoot && !data.docs.workItemsExists &&
              <p className="text-xs text-destructive">This folder does not exist on the machine running Aura.</p>}
            <label className="block text-xs text-muted-foreground">Archive folder (optional)
              <Input value={archive} onChange={(e) => setArchive(e.target.value)}
                placeholder={data?.docs.archiveRoot || 'Defaults to "<docs folder>-archive"'} className="font-mono" />
            </label>
            <div className="flex items-center gap-3">
              <Button type="submit" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</Button>
              {save.isSuccess && <span className="text-sm text-muted-foreground">Saved.</span>}
              {save.error && <span className="text-sm text-destructive">{(save.error as Error).message}</span>}
            </div>
          </form>
          <p className="text-xs text-muted-foreground">The folder is read by the Aura server, so it must be a path on the machine it runs on.</p>
        </CardContent>
      </Card>

      <PreviewRootsCard roots={data?.docs.previewRoots} example={example} />

      <SettingsAgentsCard settings={data} />

      <Card>
        <CardHeader><CardTitle className="text-base">Backup and sharing</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Export everything (nodes, relations, history and vocabulary) to one JSON file, or load such a file into this
            server. Folder settings are not included because they belong to this machine.
          </p>
          <div>
            <a href={EXPORT_URL} download><Button type="button" variant="outline">Export to file</Button></a>
          </div>
          <div className="space-y-2">
            <input type="file" accept=".json,application/json"
              onChange={(e) => { doImport.reset(); setImportFile(e.target.files?.[0] ?? null) }} className="text-sm" />
            {importFile && !needsReplace && (
              <div><Button type="button" disabled={doImport.isPending} onClick={() => doImport.mutate(false)}>Import {importFile.name}</Button></div>
            )}
            {importFile && needsReplace && (
              <div className="space-y-2 rounded-md border border-destructive p-3">
                <p className="text-sm">This server already has data. Replacing deletes every existing node, relation and event and loads the file instead. This cannot be undone.</p>
                <Button type="button" variant="destructive" disabled={doImport.isPending} onClick={() => doImport.mutate(true)}>Replace existing data</Button>
              </div>
            )}
            {doImport.error && !needsReplace && <p className="text-sm text-destructive">{doImport.error.message}</p>}
            {doImport.isSuccess && (
              <p className="text-sm text-muted-foreground">
                Imported {doImport.data.imported.nodes} nodes, {doImport.data.imported.edges} relations and {doImport.data.imported.events} events.
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Appearance</CardTitle></CardHeader>
        <CardContent>
          <select value={theme} onChange={(e) => setTheme(e.target.value as Theme)}
            className="flex h-9 rounded-md border border-input bg-background px-3 text-sm">
            <option value="system">Follow system</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </CardContent>
      </Card>

      {data && (
        <Card>
          <CardHeader><CardTitle className="text-base">Server</CardTitle></CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p className="text-xs text-muted-foreground">Read-only. These are set when the server starts (see the README).</p>
            <dl className="grid grid-cols-[8rem_1fr] gap-y-1">
              <dt className="text-muted-foreground">Listening on</dt><dd className="font-mono break-all">{data.runtime.urls}</dd>
              <dt className="text-muted-foreground">Database</dt><dd className="font-mono break-all">{data.runtime.databasePath}</dd>
              <dt className="text-muted-foreground">Platform</dt><dd>{data.runtime.platform}</dd>
              {data.runtime.version && <><dt className="text-muted-foreground">Version</dt><dd>{data.runtime.version}</dd></>}
            </dl>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
