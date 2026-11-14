/**
 * Authenticated GET/HEAD /api/file reads file responses through the composed
 * filesystem provider: inline views stay inside the attachment image cap, while
 * a save (`download=1`) streams up to the Host save cap. Paths and MIME types do
 * not restrict access; the connection service authenticates requests before this
 * handler. A request without the current `v` version is redirected, uncached, to
 * the versioned URL, whose response is cacheable indefinitely.
 * @module @deepseek-ai/dsh-api-session-controller/media-references
 */

import { isAbsolute } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import type {} from '@deepseek-ai/dsh-client-connection'
import type {} from '@deepseek-ai/dsh-attachment'
import { FsError, type FileSystem, type FsTarget } from '@deepseek-ai/dsh-fs'
import mime from 'mime-types'

const BASE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  // HTML and SVG files may be opened directly on the authenticated API origin.
  'Content-Security-Policy': "sandbox; default-src 'none'",
}
const NO_STORE = { ...BASE_HEADERS, 'Cache-Control': 'private, no-store' }
// A versioned URL names one file version, so its response never changes.
const VERSIONED = { ...BASE_HEADERS, 'Cache-Control': 'private, max-age=31536000, immutable' }

/** Request parameter that asks for the bytes as a saved file instead of an inline view. */
const DOWNLOAD_PARAMETER = 'download'

/**
 * Byte window a saved file is streamed in. This is Host residency, not policy: one
 * window is held at a time whatever the file size or the configured save cap, and
 * remote providers serve exactly the window rather than the whole file.
 */
const SAVE_WINDOW_BYTES = 4 * 1024 * 1024

/** Save policy resolved from `SessionController.Config.fileDownloadMaxBytes`. */
interface FileSaveConfig {
  /** Largest file `/api/file?download=1` serves, in bytes. */
  readonly maxBytes: number
}

/**
 * Characters a saved file name cannot carry: control characters (including the
 * CR and LF that would otherwise let a file name extend the response header),
 * path separators, and glyphs reserved by Windows or the shell.
 */
const UNSAFE_NAME_CHARACTERS = /[\u0000-\u001f\u007f"\\/|<>:?*]/gu

/** Characters `encodeURIComponent` leaves alone that RFC 5987 `value-chars` excludes. */
const RESERVED_IN_EXTENSION = /[!'()*]/gu

/** Final path segment of a resolved path, in either separator spelling. */
function nameOf(path: string): string {
  const trimmed = path.replace(/[/\\]+$/u, '')
  return trimmed.slice(Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\')) + 1)
}

/**
 * `Content-Disposition` that saves the resolved target under its own name.
 * @param displayPath - resolved path as the Host displays it, so a symlink serves the target's name.
 * @returns RFC 6266 header value with an ASCII fallback name and a UTF-8 name.
 */
function attachmentDisposition(displayPath: string): string {
  const name = nameOf(displayPath).replace(UNSAFE_NAME_CHARACTERS, '_').replace(/[. ]+$/u, '') || 'download'
  const fallback = name.replace(/[^\x20-\x7e]/gu, '_')
  const extended = encodeURIComponent(name).replace(RESERVED_IN_EXTENSION, character => `%${character.charCodeAt(0).toString(16).toUpperCase()}`)
  return `attachment; filename="${fallback}"; filename*=UTF-8''${extended}`
}

async function serveFile(
  request: Request,
  fs: FileSystem,
  maxBytes: number,
  saveMaxBytes: number,
): Promise<Response> {
  const fail = (status: number, text: string): Response =>
    new Response(request.method === 'HEAD' ? null : text, { status, headers: NO_STORE })
  const parameters = new URL(request.url).searchParams
  const path = parameters.get('path')
  if (path === null || path.length === 0) return fail(400, 'missing path')
  if (path.includes('\0') || !isAbsolute(path)) return fail(400, 'absolute path required')
  try {
    const target = await fs.resolve(path, { signal: request.signal })
    const info = await fs.stat(target, request.signal)
    if (info === undefined) return fail(404, 'not found')
    if (info.type !== 'file') return fail(403, 'not a regular file')
    const saving = parameters.has(DOWNLOAD_PARAMETER)
    const cap = saving ? saveMaxBytes : maxBytes
    if (info.size !== undefined && info.size > cap) return fail(413, 'file exceeds byte limit')
    if (parameters.get('v') !== info.version) {
      // Relative to the request URL, so deployment prefixes and the Desktop scheme are kept.
      // A save rides the redirect, so the downloader reaches the versioned URL itself.
      const query = new URLSearchParams({ path, v: info.version })
      if (saving) query.set(DOWNLOAD_PARAMETER, '1')
      const location = `?${query.toString()}`
      return new Response(null, { status: 302, headers: { ...NO_STORE, Location: location } })
    }
    const headers: Record<string, string> = {
      ...VERSIONED,
      'Content-Type': mime.lookup(target.displayPath) || 'application/octet-stream',
    }
    if (saving) headers['Content-Disposition'] = attachmentDisposition(target.displayPath)
    if (request.method === 'HEAD') {
      if (info.size !== undefined) headers['Content-Length'] = String(info.size)
      return new Response(null, { headers })
    }
    if (!saving) {
      const bytes = await fs.readBytes(target, request.signal, cap)
      headers['Content-Length'] = String(bytes.byteLength)
      return new Response(bytes.slice(), { headers })
    }
    // A save asks for the whole file, so it is bounded by the Host save cap and
    // streamed instead of buffered. The size comes from the `stat` above and the
    // first window is read before the response is composed, so a provider refusal
    // still reaches the client as a status, not a committed body.
    if (info.size === undefined) {
      // Without a size the response can carry neither `Content-Length` nor a
      // streaming bound, so the provider read enforces the cap while reading.
      const bytes = await fs.readBytes(target, request.signal, cap)
      headers['Content-Length'] = String(bytes.byteLength)
      return new Response(bytes.slice(), { headers })
    }
    headers['Content-Length'] = String(info.size)
    const first = await fs.readByteRange(target, { offset: 0, length: Math.min(SAVE_WINDOW_BYTES, info.size) }, request.signal)
    return new Response(saveBody(fs, target, info.size, first, request.signal), { headers })
  } catch (error: unknown) {
    if (!(error instanceof FsError)) throw error
    const statuses: Partial<Record<FsError['code'], number>> = {
      FS_NOT_FOUND: 404,
      FS_NOT_REGULAR_FILE: 403,
      FS_PERMISSION_DENIED: 403,
      FS_SANDBOX_DENIED: 403,
      FS_TOO_LARGE: 413,
      FS_ABORTED: 499,
    }
    return fail(statuses[error.code] ?? 500, error.code)
  }
}

/**
 * Body of a saved file: the primed first window, then the rest of the file in fixed
 * windows so the Host never holds more than one window. The body ends at the last
 * byte, at an empty window (the file shrank below `Content-Length`), or at a client
 * disconnect; a read failure after the status is committed propagates so the
 * transport drops the connection and the client reports a failed download.
 * @param fs - filesystem provider that resolved `target`.
 * @param target - resolved file to stream.
 * @param size - size reported by `stat`, mirrored in `Content-Length`.
 * @param first - window already read before the response was composed.
 * @param signal - request signal, aborted when the client disconnects.
 * @returns streamed body carrying at most `size` bytes.
 */
function saveBody(
  fs: FileSystem,
  target: FsTarget,
  size: number,
  first: Uint8Array,
  signal: AbortSignal,
): ReadableStream<Uint8Array> {
  let position = 0
  let primed = true
  // Read the flag through a call: `aborted` is external state that an `await` can
  // change, and a direct property test would be narrowed across that await.
  const disconnected = (): boolean => signal.aborted
  // `highWaterMark: 0` keeps pull demand-driven: the Host reads the next window
  // only when the transport has taken the previous one, so no window is queued ahead.
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (disconnected() || position >= size) {
        controller.close()
        return
      }
      let chunk: Uint8Array
      if (primed) {
        primed = false
        chunk = first
      } else {
        try {
          chunk = await fs.readByteRange(target, { offset: position, length: Math.min(SAVE_WINDOW_BYTES, size - position) }, signal)
        } catch (error: unknown) {
          // Only a disconnect ends an already-committed body quietly.
          if (!disconnected()) throw error
          controller.close()
          return
        }
      }
      if (chunk.byteLength === 0) {
        controller.close()
        return
      }
      position += chunk.byteLength
      controller.enqueue(chunk)
    },
  }, { highWaterMark: 0 })
}

/** Save cap validator; the owning plugin resolves the deployed default. */
const SAVE_CONFIG: z<FileSaveConfig> = z.object({ maxBytes: z.number().step(1).min(1) })

/**
 * File-display contribution. The connection service supplies authentication;
 * `ctx.fs` supplies the execution world's paths, reads, and access policy.
 */
export const SessionMediaReferences = {
  inject: ['connection', 'fs', 'attachments'],
  Config: SAVE_CONFIG,
  apply(ctx: Context, config: FileSaveConfig): void {
    const maxBytes = ctx.attachments.imageLimits.maxImageBytes
    ctx.effect(() => ctx.connection.fetch.register({
      path: '/api/file',
      methods: ['GET', 'HEAD'],
      requestBody: 'buffered',
      fetch: request => serveFile(request, ctx.fs, maxBytes, config.maxBytes),
    }), 'session-controller: /api/file')
  },
}

