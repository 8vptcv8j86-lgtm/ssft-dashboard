// Single Vercel Serverless Function for every /api/* route.
// Hobby allows at most 12 functions per deployment, so the individual handlers live in
// server/api and this catch-all dispatches to them. Netlify keeps its own functions,
// which import the same handlers from server/api.
import agent from '../server/api/agent'
import audit from '../server/api/audit'
import authEnrollWindow from '../server/api/auth-enroll-window'
import authLoginOptions from '../server/api/auth-login-options'
import authLoginVerify from '../server/api/auth-login-verify'
import authPasskeyStatus from '../server/api/auth-passkey-status'
import authRegisterOptions from '../server/api/auth-register-options'
import authRegisterVerify from '../server/api/auth-register-verify'
import intake from '../server/api/intake'
import lists from '../server/api/lists'
import login from '../server/api/login'
import logout from '../server/api/logout'
import pipeline from '../server/api/pipeline'
import queue from '../server/api/queue'
import screen from '../server/api/screen'
import session from '../server/api/session'
import vessel from '../server/api/vessel'
import watch from '../server/api/watch'

type Handler = (req: any, res: any) => Promise<unknown> | unknown

const routes: Record<string, Handler> = {
  agent,
  audit,
  'auth/enroll-window': authEnrollWindow,
  'auth/login-options': authLoginOptions,
  'auth/login-verify': authLoginVerify,
  'auth/passkey-status': authPasskeyStatus,
  'auth/register-options': authRegisterOptions,
  'auth/register-verify': authRegisterVerify,
  intake,
  lists,
  login,
  logout,
  pipeline,
  queue,
  screen,
  session,
  vessel,
  watch,
  // Netlify scheduled names, kept so a cron or manual call reaches the same watch handler.
  'watch-schedule': watch,
  'watch-rescreen': watch,
}

function routeKey(req: { url?: string; query?: Record<string, unknown> }): string {
  const fromQuery = req.query?.path
  if (Array.isArray(fromQuery) && fromQuery.length) return fromQuery.map(String).join('/')
  if (typeof fromQuery === 'string' && fromQuery) return fromQuery
  const pathname = new URL(req.url || '/', 'http://localhost').pathname
  return pathname.replace(/^\/api\/?/, '').replace(/\/+$/, '')
}

export default async function handler(req: any, res: any) {
  const key = routeKey(req).replace(/^\.netlify\/functions\//, '')
  const target = routes[key]
  if (!target) {
    res.setHeader('Cache-Control', 'no-store')
    res.status(404).json({ error: 'Unknown API route.' })
    return
  }
  if (!req.query || typeof req.query !== 'object') {
    req.query = Object.fromEntries(new URL(req.url || '/', 'http://localhost').searchParams.entries())
  }
  await target(req, res)
}
