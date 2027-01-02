import assert from 'node:assert/strict'
import { readdir } from 'node:fs/promises'
import { describe, it } from 'node:test'
import handler from '../api/[...path].ts'

function mockRes() {
  const out: { status: number; body: any; headers: Record<string, string> } = { status: 200, body: null, headers: {} }
  const res = {
    status(code: number) { out.status = code; return res },
    json(body: unknown) { out.body = body },
    setHeader(name: string, value: string) { out.headers[name] = value },
  }
  return { out, res }
}

describe('vercel catch-all api router', () => {
  it('keeps the Vercel api directory to one function', async () => {
    const files = (await readdir(new URL('../api/', import.meta.url))).filter((name) => /\.(ts|js|mjs)$/.test(name))
    assert.deepEqual(files, ['[...path].ts'])
  })

  it('routes list status and nested auth routes', async () => {
    const lists = mockRes()
    await handler({ url: '/api/lists', method: 'GET', headers: {}, query: { path: ['lists'] } }, lists.res)
    assert.equal(lists.out.status, 200)
    assert.ok(Array.isArray(lists.out.body.sources) && lists.out.body.sources.length >= 3)

    const auth = mockRes()
    await handler({ url: '/api/auth/passkey-status', method: 'GET', headers: {}, query: { path: ['auth', 'passkey-status'] } }, auth.res)
    assert.equal(auth.out.status, 200)
  })

  it('screens through the router and returns 404 for unknown routes', async () => {
    const cuba = mockRes()
    await handler({
      url: '/api/screen',
      method: 'POST',
      headers: {},
      query: { path: ['screen'] },
      body: { vesselName: 'MV Test', shipper: 'Banco Nacional de Cuba', consignee: 'Sample Buyer', originPort: 'Havana', destinationPort: 'Miami' },
    }, cuba.res)
    assert.equal(cuba.out.status, 200)
    assert.equal(cuba.out.body.overall, 'Blocked')

    const missing = mockRes()
    await handler({ url: '/api/does-not-exist', method: 'GET', headers: {}, query: { path: ['does-not-exist'] } }, missing.res)
    assert.equal(missing.out.status, 404)
  })
})
