/** Native file-action contribution shared by delivery cards and change review. */
import type { PresentedOpenOutcome } from './present-open.ts'
import type { PresentedAction } from '../presented.ts'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface SlotMap {
    /** Controls on one delivered file: opening through its authorized Session event route, and saving it through the file route. */
    'deliverables.file.actions': {
      kind: 'list'
      scope: 'session'
      owner: {
        /** Authenticated document-relative action route carrying Session event coordinates. */
        readonly actionUrl: string
        /** Absolute Host path of the file, fetched by a browser that has no local desktop. */
        readonly absolutePath: string
        readonly available: boolean
        readonly pending: boolean
        /** Execute the selected native action, publish status on the owning file surface, and report what settled. */
        readonly onAction: (action: PresentedAction, application?: string) => Promise<PresentedOpenOutcome>
      }
    }
    /** The same file actions owned by a changed-file review tab. */
    'deliverables.review.file.actions': {
      kind: 'list'
      scope: 'session'
      owner: SlotMap['deliverables.file.actions']['owner']
    }
  }
}
