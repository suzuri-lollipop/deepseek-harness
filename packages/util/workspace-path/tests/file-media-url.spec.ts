import { describe, expect, it } from 'vitest'
import { fileDownloadUrl, fileMediaUrl } from '../src/index.ts'

describe('fileMediaUrl', () => {
  it.each(['/work/测试 文件#100%.png', 'C:\\work\\测试 文件.png'])(
    'preserves the decoded native path %s under a mounted application', (path) => {
      const url = new URL(fileMediaUrl('https://host/tools/dsh/', path)!)
      expect(url.pathname).toBe('/tools/dsh/api/file')
      expect(url.searchParams.get('path')).toBe(path)
    },
  )
  it.each(['image.png', '//host/image.png', '\\\\host\\image.png', '/work/\u0000.png', '/work/\n.png'])(
    'rejects a non-local or invalid path %s', (path) => {
      expect(fileMediaUrl('https://host/', path)).toBeUndefined()
    },
  )
  it.each(['dsh-app://app/', 'dsh-app://app/index.html'])(
    'serves decoded native paths through the Desktop application %s', (base) => {
      for (const path of ['/work/测试 文件#100%.png', 'C:\\work\\测试 文件.png']) {
        const url = new URL(fileMediaUrl(base, path)!)
        expect(url.href.split('?')[0]).toBe('dsh-app://app/api/file')
        expect(url.searchParams.get('path')).toBe(path)
      }
    },
  )
  it.each(['file:///app/', 'dsh-app://shell/', 'dsh-app://app.example/', 'dsh-app://app:80/',
    'dsh-app://user@app/', 'dsh-app://app@other/', 'about:blank'])(
    'rejects an unsupported application base %s', (base) => {
      expect(fileMediaUrl(base, '/work/image.png')).toBeUndefined()
    },
  )
})

describe('fileDownloadUrl', () => {
  it.each(['/work/测试 文件#100%.png', 'C:\\work\\测试 文件.png'])(
    'asks the file route to save the decoded native path %s as an attachment', (path) => {
      const url = new URL(fileDownloadUrl('https://host/tools/dsh/', path)!)
      expect(url.pathname).toBe('/tools/dsh/api/file')
      expect(url.searchParams.get('path')).toBe(path)
      expect(url.searchParams.get('download')).toBe('1')
    },
  )
  it('keeps the Desktop application transport', () => {
    const url = new URL(fileDownloadUrl('dsh-app://app/index.html', '/work/报告.pdf')!)
    expect(url.href.split('?')[0]).toBe('dsh-app://app/api/file')
    expect(url.searchParams.get('path')).toBe('/work/报告.pdf')
    expect(url.searchParams.get('download')).toBe('1')
  })
  it('rejects the paths and bases the inline route rejects', () => {
    expect(fileDownloadUrl('https://host/', 'image.png')).toBeUndefined()
    expect(fileDownloadUrl('https://host/', '//host/image.png')).toBeUndefined()
    expect(fileDownloadUrl('about:blank', '/work/image.png')).toBeUndefined()
  })
})
