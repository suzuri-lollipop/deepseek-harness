/** Save-to-device control for the file behind a delivery card, review tab, or document header. */
import type { ReactNode } from 'react'
import { IconDownloadOutlineRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { fileDownloadUrl, pathPartsOf } from '@deepseek-ai/dsh-util-workspace-path'
import type {} from '@deepseek-ai/dsh-client-ui-deliverables/client'
import css from './DownloadFileAction.module.css'
import type { NS } from './locales.ts'

/** Slot inputs the control reads: the absolute Host path of the file it saves. */
export type DownloadFileActionProps = Pick<PropsRuntime<'deliverables.file.actions'>, 'absolutePath'> & PropsLocale<typeof NS>

/**
 * Save the file through the authenticated file route, which needs no local
 * Host desktop, so remote and mobile browsers get the same entry point as the
 * native opening control gets on a desktop. The link names the saved file after
 * the delivered path and the route answers with the name of the path it
 * resolved: Android's downloader reads neither `filename*` nor a valueless
 * `download` attribute, and would otherwise save the route's own name with a
 * MIME extension, such as `file.txt`. The route enforces its own size limit, so
 * a file too large to serve ends in the browser's failed download.
 * @param props - absolute path of the served file and localized copy.
 * @returns the save control, or null when the transport or path cannot be fetched.
 */
export function DownloadFileAction(props: DownloadFileActionProps): ReactNode {
  const url = fileDownloadUrl(document.baseURI, props.absolutePath)
  if (url === undefined) return null
  const { name } = pathPartsOf(props.absolutePath)
  const label = props.t('path.download', { name })
  return <Tooltip portal label={label} side="bottom" delayMs={500}>
    <a className={css.control} href={url} download={name} aria-label={label} data-download-file>
      <IconDownloadOutlineRegular size={13} />
    </a>
  </Tooltip>
}
