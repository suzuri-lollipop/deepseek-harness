/** Japanese language pack: one `ja` catalog entry plus every namespace dictionary. */
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'

import { ja as agentTeamJa } from './locales/agent-team.ts'
import { ja as approvalJa } from './locales/approval.ts'
import { ja as chatJa } from './locales/chat.ts'
import { ja as commandJa } from './locales/command.ts'
import { ja as commonJa } from './locales/common.ts'
import { ja as conversationJa } from './locales/conversation.ts'
import { ja as cordisJa } from './locales/cordis.ts'
import { ja as deliverablesJa } from './locales/deliverables.ts'
import { ja as directoryBrowserJa } from './locales/directory-browser.ts'
import { ja as documentHtmlJa } from './locales/documentHtml.ts'
import { ja as documentMarkdownJa } from './locales/documentMarkdown.ts'
import { ja as feedbackJa } from './locales/feedback.ts'
import { ja as goalJa } from './locales/goal.ts'
import { ja as jobJa } from './locales/job.ts'
import { jaLanguage } from './locales/language.ts'
import { ja as modelJa } from './locales/model.ts'
import { ja as openInAppJa } from './locales/open-in-app.ts'
import { ja as permissionAccessJa } from './locales/permission.access.ts'
import { ja as planJa } from './locales/plan.ts'
import { ja as pluginManagerJa } from './locales/pluginManager.ts'
import { ja as questionJa } from './locales/question.ts'
import { ja as referenceJa } from './locales/reference.ts'
import { ja as scheduleCatalogJa } from './locales/schedule.catalog.ts'
import { ja as sessionLogDownloadJa } from './locales/session-log-download.ts'
import { ja as settingsAgentPresetJa } from './locales/settings.agentPreset.ts'
import { ja as settingsArchivedSessionsJa } from './locales/settings.archivedSessions.ts'
import { ja as settingsLocaleJa } from './locales/settings.locale.ts'
import { ja as settingsModelsJa } from './locales/settings.models.ts'
import { ja as settingsPermissionJa } from './locales/settings.permission.ts'
import { ja as settingsPluginInventoryJa } from './locales/settings.pluginInventory.ts'
import { ja as settingsPluginsJa } from './locales/settings.plugins.ts'
import { ja as settingsThemeJa } from './locales/settings.theme.ts'
import { ja as settingsJa } from './locales/settings.ts'
import { ja as settingsWebSearchBraveJa } from './locales/settings.webSearchBrave.ts'
import { ja as sidebarJa } from './locales/sidebar.ts'
import { ja as sidebarBrowserJa } from './locales/sidebarBrowser.ts'
import { ja as sidebarCodePreviewJa } from './locales/sidebarCodePreview.ts'
import { ja as sidebarDocumentPreviewJa } from './locales/sidebarDocumentPreview.ts'
import { ja as sidebarFilesJa } from './locales/sidebarFiles.ts'
import { ja as sidebarImageJa } from './locales/sidebarImage.ts'
import { ja as sidebarOfficeJa } from './locales/sidebarOffice.ts'
import { ja as sidebarPdfJa } from './locales/sidebarPdf.ts'
import { ja as sidebarRightJa } from './locales/sidebarRight.ts'
import { ja as sidebarTerminalJa } from './locales/sidebarTerminal.ts'
import { ja as skillJa } from './locales/skill.ts'
import { ja as slashMenuJa } from './locales/slash.menu.ts'
import { ja as subagentJa } from './locales/subagent.ts'
import { ja as trajectoryJa } from './locales/trajectory.ts'
import { ja as workflowRunJa } from './locales/workflowRun.ts'
import { ja as workspaceJa } from './locales/workspace.ts'

/** Required services: the locale runtime that owns languages and dictionaries. */
export const inject = ['locale']

/** Namespace dictionaries this pack owns, in profile rollout order. */
const DICTIONARIES: readonly [namespace: string, dict: Record<string, string>][] = [
  ['common', commonJa],
  ['settings.locale', settingsLocaleJa],
  ['settings', settingsJa],
  ['settings.theme', settingsThemeJa],
  ['settings.models', settingsModelsJa],
  ['settings.plugins', settingsPluginsJa],
  ['settings.pluginInventory', settingsPluginInventoryJa],
  ['settings.agentPreset', settingsAgentPresetJa],
  ['settings.permission', settingsPermissionJa],
  ['permission.access', permissionAccessJa],
  ['settings.archivedSessions', settingsArchivedSessionsJa],
  ['settings.webSearchBrave', settingsWebSearchBraveJa],
  ['pluginManager', pluginManagerJa],
  ['session-log-download', sessionLogDownloadJa],
  ['model', modelJa],
  ['cordis', cordisJa],
  ['conversation', conversationJa],
  ['slash.menu', slashMenuJa],
  ['chat', chatJa],
  ['question', questionJa],
  ['feedback', feedbackJa],
  ['approval', approvalJa],
  ['command', commandJa],
  ['open-in-app', openInAppJa],
  ['trajectory', trajectoryJa],
  ['job', jobJa],
  ['subagent', subagentJa],
  ['workflowRun', workflowRunJa],
  ['plan', planJa],
  ['goal', goalJa],
  ['schedule.catalog', scheduleCatalogJa],
  ['deliverables', deliverablesJa],
  ['skill', skillJa],
  ['agent-team', agentTeamJa],
  ['sidebar', sidebarJa],
  ['sidebarRight', sidebarRightJa],
  ['sidebarFiles', sidebarFilesJa],
  ['sidebarBrowser', sidebarBrowserJa],
  ['sidebarTerminal', sidebarTerminalJa],
  ['workspace', workspaceJa],
  ['reference', referenceJa],
  ['directory-browser', directoryBrowserJa],
  ['sidebarDocumentPreview', sidebarDocumentPreviewJa],
  ['sidebarCodePreview', sidebarCodePreviewJa],
  ['sidebarImage', sidebarImageJa],
  ['sidebarOffice', sidebarOfficeJa],
  ['sidebarPdf', sidebarPdfJa],
  ['documentHtml', documentHtmlJa],
  ['documentMarkdown', documentMarkdownJa],
]

/**
 * Client plugin body: add Japanese to the shared language catalog and register
 * one `ja` dictionary per namespace. Namespaces keep their original owner;
 * lookups for a key this pack does not carry fall through the fallback chain.
 * @param ctx - client cordis context.
 */
export function apply(ctx: ClientContext): void {
  ctx.effect(
    () => ctx.locale.addLanguage(jaLanguage),
    'ui-locale-ja: Japanese language definition',
  )
  for (const [namespace, dict] of DICTIONARIES) {
    ctx.effect(() => ctx.locale.register(namespace, jaLanguage.id, dict), `ui-locale-ja: ${namespace} dictionary`)
  }
}
