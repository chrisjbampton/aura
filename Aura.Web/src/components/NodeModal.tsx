import { NodeDetailView } from '@/components/node/NodeDetailView'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useNodeModal } from '@/lib/nodeModal'

/** The open node, over whatever page is underneath. Mounted once, by the app shell. */
export function NodeModal() {
  const { openKey, close } = useNodeModal()
  return (
    <Dialog open={openKey !== undefined} onOpenChange={(open) => { if (!open) close() }}>
      {openKey !== undefined && (
        <DialogContent
          className="flex h-[85vh] w-[75vw] max-w-none flex-col gap-0 p-0"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <DialogTitle className="sr-only">Node {openKey}</DialogTitle>
          <DialogDescription className="sr-only">Details of node {openKey}</DialogDescription>
          {/* Keyed so that moving to another node starts at the top with a clean form. */}
          <div key={openKey} className="min-h-0 flex-1 overflow-auto p-6 pt-12">
            <NodeDetailView nodeKey={openKey} onDeleted={close} />
          </div>
        </DialogContent>
      )}
    </Dialog>
  )
}
