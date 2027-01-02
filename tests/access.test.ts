import assert from 'node:assert/strict'
import { describe, it, beforeEach } from 'node:test'
import login from '../server/api/login.ts'
import logout from '../server/api/logout.ts'
import session from '../server/api/session.ts'
import queue from '../server/api/queue.ts'
import pipeline from '../server/api/pipeline.ts'
import audit from '../server/api/audit.ts'
import watch from '../server/api/watch.ts'
import intake from '../server/api/intake.ts'
import vessel from '../server/api/vessel.ts'
import lists from '../server/api/lists.ts'
import screen from '../server/api/screen.ts'
import { resetRateLimits } from '../lib/guardrails.js'
import { resetMemoryStore } from '../lib/store.js'

type Call = { status: number; body: any; headers: Record<string, string> }

function mockRes() {
  const headers: Record<string, string> = {}
  const out: Call = { status: 0, body: null, headers }
  const res = {
    status(code: number) {
      out.status = code
      return res
    },
    json(body: unknown) {
      out.body = body
    },
    setHeader(name: string, value: string) {
      headers[name] = value
    },
  }
  return { res, out }
}

async function call(handler: Function, req: Record<string, unknown>) {
  const { res, out } = mockRes()
  await handler(req, res)
  return out
}

describe('owner access lock', () => {
  beforeEach(() => {
    process.env.SSFT_STORE = 'memory'
    process.env.SSFT_ACCESS_CODE = 'owner-secret'
    resetMemoryStore()
    resetRateLimits()
  })

  it('fails closed with 401 when SSFT_ACCESS_CODE is unset', async () => {
    delete process.env.SSFT_ACCESS_CODE
    const locked = await call(queue, { method: 'GET', headers: { cookie: 'ssft_access=anything' } })
    assert.equal(locked.status, 401)
    const loginTry = await call(login, { method: 'POST', body: { code: 'anything' }, headers: {} })
    assert.equal(loginTry.status, 401)
  })

  it('returns 401 for stored-data APIs when the code is missing or wrong', async () => {
    for (const handler of [queue, audit, watch, session]) {
      const missing = await call(handler, { method: 'GET', headers: {} })
      assert.equal(missing.status, 401)
    }
    const wrong = await call(pipeline, { method: 'POST', headers: { 'x-ssft-access-code': 'nope' }, body: { text: 'Vessel: X' } })
    assert.equal(wrong.status, 401)
    const intakeDenied = await call(intake, { method: 'POST', headers: {}, body: { text: 'Vessel: HAWAII' } })
    assert.equal(intakeDenied.status, 401)
    const vesselDenied = await call(vessel, { method: 'POST', headers: {}, body: { vesselName: 'HAWAII' } })
    assert.equal(vesselDenied.status, 401)
  })

  it('accepts a matching header or cookie and sets a 90-day HttpOnly cookie', async () => {
    const denied = await call(login, { method: 'POST', body: { code: 'wrong' }, headers: { 'x-forwarded-for': '203.0.113.9' } })
    assert.equal(denied.status, 401)
    const ok = await call(login, { method: 'POST', body: { code: 'owner-secret' }, headers: { 'x-forwarded-for': '203.0.113.9' } })
    assert.equal(ok.status, 200)
    assert.match(ok.headers['Set-Cookie'], /HttpOnly/)
    assert.match(ok.headers['Set-Cookie'], /Secure/)
    assert.match(ok.headers['Set-Cookie'], /SameSite=Lax/)
    assert.match(ok.headers['Set-Cookie'], /Max-Age=7776000/)
    const viaCookie = await call(queue, { method: 'GET', headers: { cookie: 'ssft_access=owner-secret' } })
    assert.equal(viaCookie.status, 200)
    const viaHeader = await call(session, { method: 'GET', headers: { 'x-ssft-access-code': 'owner-secret' } })
    assert.equal(viaHeader.status, 200)
    const signedOut = await call(logout, { method: 'POST', headers: {} })
    assert.equal(signedOut.status, 200)
    assert.match(signedOut.headers['Set-Cookie'], /Max-Age=0/)
  })

  it('keeps list health and sample screening public', async () => {
    const health = await call(lists, { method: 'GET', headers: {} })
    assert.equal(health.status, 200)
    const sample = await call(screen, {
      method: 'POST',
      headers: {},
      body: {
        vesselName: 'MV Harbor Lantern',
        imo: '9345673',
        shipper: 'Sample Tide Exports',
        consignee: 'Island Delivery Services',
        originPort: 'USMIA',
        destinationPort: 'USSTX',
        vesselOwner: 'Sample Harbor Holdings',
      },
    })
    assert.equal(sample.status, 200)
    assert.equal(sample.body.overall, 'Clear')
  })

  it('rate limits login tries to about 10 per 15 minutes per IP', async () => {
    const headers = { 'x-forwarded-for': '198.51.100.20' }
    for (let i = 0; i < 10; i += 1) {
      const attempt = await call(login, { method: 'POST', body: { code: 'wrong' }, headers })
      assert.equal(attempt.status, 401)
    }
    const blocked = await call(login, { method: 'POST', body: { code: 'wrong' }, headers })
    assert.equal(blocked.status, 429)
  })
})
