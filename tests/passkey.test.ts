import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import enrollWindow from '../server/api/auth-enroll-window.ts'
import registerOptions from '../server/api/auth-register-options.ts'
import registerVerify from '../server/api/auth-register-verify.ts'
import loginOptions from '../server/api/auth-login-options.ts'
import loginVerify from '../server/api/auth-login-verify.ts'
import { resetMemoryStore } from '../lib/store.js'
import { closeEnrollWindow, loadCredentials, openEnrollWindow, saveCredentials } from '../lib/passkey.js'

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

const hostHeaders = { host: 'ssft-dashboard.netlify.app', 'x-forwarded-proto': 'https' }

describe('passkey owner sign-in', () => {
  beforeEach(() => {
    process.env.SSFT_STORE = 'memory'
    process.env.SSFT_ACCESS_CODE = 'owner-secret'
    resetMemoryStore()
  })

  it('refuses to open the enrollment window without the access code', async () => {
    const denied = await call(enrollWindow, { method: 'POST', headers: hostHeaders, body: { code: 'wrong' } })
    assert.equal(denied.status, 401)
    delete process.env.SSFT_ACCESS_CODE
    const closed = await call(enrollWindow, { method: 'POST', headers: hostHeaders, body: { code: 'owner-secret' } })
    assert.equal(closed.status, 401)
  })

  it('opens a 30-minute enrollment window with the access code', async () => {
    const opened = await call(enrollWindow, { method: 'POST', headers: hostHeaders, body: { code: 'owner-secret' } })
    assert.equal(opened.status, 200)
    const expires = Date.parse(opened.body.expiresAt)
    assert.ok(expires - Date.now() > 29 * 60 * 1000)
    assert.ok(expires - Date.now() <= 30 * 60 * 1000 + 2000)
  })

  it('never offers registration options to an anonymous visitor when the window is closed', async () => {
    const denied = await call(registerOptions, { method: 'POST', headers: hostHeaders })
    assert.equal(denied.status, 401)
  })

  it('offers registration options only while no passkey exists and the window is open', async () => {
    await openEnrollWindow()
    const allowed = await call(registerOptions, { method: 'POST', headers: hostHeaders })
    assert.equal(allowed.status, 200)
    assert.equal(allowed.body.rp.id, 'ssft-dashboard.netlify.app')
    assert.ok(allowed.body.challenge)
  })

  it('closes anonymous enrollment after a passkey exists, even if the window is still marked open', async () => {
    await saveCredentials([{ id: 'cred-1', publicKey: 'abc', counter: 0, transports: ['internal'] }])
    await openEnrollWindow()
    const denied = await call(registerOptions, { method: 'POST', headers: hostHeaders })
    assert.equal(denied.status, 401)
  })

  it('lets an already signed-in owner start registration', async () => {
    await saveCredentials([{ id: 'cred-1', publicKey: 'abc', counter: 0, transports: ['internal'] }])
    await closeEnrollWindow()
    const allowed = await call(registerOptions, {
      method: 'POST',
      headers: { ...hostHeaders, cookie: 'ssft_access=owner-secret' },
    })
    assert.equal(allowed.status, 200)
    assert.equal(allowed.body.rp.id, 'ssft-dashboard.netlify.app')
  })

  it('rejects a forged registration or login response', async () => {
    await openEnrollWindow()
    await call(registerOptions, { method: 'POST', headers: hostHeaders })
    const forgedRegister = await call(registerVerify, {
      method: 'POST',
      headers: hostHeaders,
      body: { id: 'nope', rawId: 'nope', type: 'public-key', response: {} },
    })
    assert.equal(forgedRegister.status, 400)
    assert.equal((await loadCredentials()).length, 0)

    const missing = await call(loginOptions, { method: 'GET', headers: hostHeaders })
    assert.equal(missing.status, 400)

    await saveCredentials([{ id: 'cred-1', publicKey: 'YWJj', counter: 0, transports: ['internal'] }])
    const options = await call(loginOptions, { method: 'GET', headers: hostHeaders })
    assert.equal(options.status, 200)
    assert.equal(options.body.rpId, 'ssft-dashboard.netlify.app')
    const forgedLogin = await call(loginVerify, {
      method: 'POST',
      headers: hostHeaders,
      body: { id: 'cred-1', rawId: 'cred-1', type: 'public-key', response: {} },
    })
    assert.equal(forgedLogin.status, 401)
    assert.equal(forgedLogin.headers['Set-Cookie'], undefined)
  })
})
