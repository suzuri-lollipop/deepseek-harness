// @vitest-environment jsdom
/** Saving a workspace file needs no Host desktop: one link to the authenticated file route. */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { makeTranslate } from '@deepseek-ai/dsh-client-test-runtime'
import { DownloadFileAction } from '../src/client/DownloadFileAction.tsx'
import { en } from '../src/client/locales.ts'

afterEach(() => { cleanup() })
const t = makeTranslate(en)

function savedLink(absolutePath: string): HTMLElement | null {
  cleanup()
  render(<DownloadFileAction absolutePath={absolutePath} t={t} />)
  return screen.queryByRole('link')
}

it('links to the authorized file route with the save flag and the file name', () => {
  const link = savedLink('/work/reports/报告 v1.pdf')
  if (link === null) throw new Error('the save control was not rendered')
  const url = new URL(link.getAttribute('href') ?? '')
  expect(url.pathname).toBe('/api/file')
  expect(url.searchParams.get('path')).toBe('/work/reports/报告 v1.pdf')
  expect(url.searchParams.get('download')).toBe('1')
  // The name rides on the link itself: a downloader that ignores Content-Disposition
  // would otherwise save the route's own name, and a nameless attribute offers it nothing.
  expect(link).toHaveProperty('download', '报告 v1.pdf')
  expect(link.getAttribute('aria-label')).toBe(en['path.download'].replace('{name}', '报告 v1.pdf'))
})

it('saves a Windows path and stays absent where no path can be fetched', () => {
  cleanup()
  render(<DownloadFileAction absolutePath="C:\\work\\notes.md" t={t} />)
  const link = screen.getByRole('link')
  expect(link).toHaveProperty('download', 'notes.md')
  expect(savedLink('work/notes.md')).toBeNull()
})
