/**
 * Real HTTP coverage proves whether native `fetch` contacts a cross-origin `Location`; mocked
 * request-init assertions alone cannot observe that boundary. The second case shows what the
 * policy prevents: without `redirect: 'error'`, fetch follows and replays the subscription
 * token onto the redirect target's origin.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { BraveSearchProvider } from '@deepseek-ai/dsh-web-search-brave'

const TEST_TOKEN = 'redirect-test-token'
const TEST_QUERY = 'private redirect query'
const targetRequests: string[] = []

let redirectOrigin: string
let targetOrigin: string

const targetServer = createServer((_request: IncomingMessage, response: ServerResponse) => {
  _request.resume()
  targetRequests.push(_request.url ?? '')
  response.writeHead(204).end()
})

const redirectServer = createServer((request: IncomingMessage, response: ServerResponse) => {
  request.resume()
  const status = Number(new URL(request.url ?? '/', 'http://fixture.test').pathname.split('/')[1])
  response.writeHead(status, { location: `${targetOrigin}/collect` }).end()
})

beforeAll(async () => {
  targetOrigin = await listen(targetServer)
  redirectOrigin = await listen(redirectServer)
})

afterAll(async () => {
  await Promise.all([close(redirectServer), close(targetServer)])
})

describe('BraveSearchProvider redirect policy', () => {
  it.each([301, 302, 303, 307, 308])('rejects HTTP %i before contacting Location', async (status) => {
    targetRequests.length = 0
    const provider = new BraveSearchProvider(() => ({ apiKey: TEST_TOKEN, baseURL: `${redirectOrigin}/${status}` }))

    await expect(provider.search({ query: TEST_QUERY }))
      .rejects.toMatchObject({ code: 'WEB_PROVIDER_ERROR' })
    expect(targetRequests).toHaveLength(0)
  })

  it('shows default following replays the subscription token onto the other origin', async () => {
    targetRequests.length = 0
    await fetch(`${redirectOrigin}/302`, { headers: { 'x-subscription-token': TEST_TOKEN } })

    expect(targetRequests).toHaveLength(1)
  })
})

/** Listen on an ephemeral loopback port and return the server origin. */
async function listen(server: Server): Promise<string> {
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const address = server.address() as AddressInfo
  return `http://127.0.0.1:${String(address.port)}`
}

/** Close a listening fixture server after every request has settled. */
async function close(server: Server): Promise<void> {
  if (!server.listening) return
  await new Promise<void>((resolve, reject) => server.close((error) => {
    if (error === undefined) resolve()
    else reject(error)
  }))
}
