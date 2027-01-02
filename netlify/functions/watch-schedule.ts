import { accessAllowed } from '../../lib/access.js'
import { refreshListSnapshot } from '../../lib/lists.js'
import { runWatch } from '../../lib/watch.js'

function headersOf(req: Request) {
  const headers: Record<string, string> = {}
  req.headers.forEach((value, key) => {
    headers[key] = value
  })
  return headers
}

async function isScheduledInvocation(req: Request) {
  const event = (req.headers.get('x-nf-event') || req.headers.get('x-netlify-event') || '').toLowerCase()
  if (event === 'schedule') return true
  try {
    const body = await req.clone().json()
    return Boolean(body && typeof body.next_run === 'string')
  } catch {
    return false
  }
}

export default async (req: Request) => {
  if (!(await isScheduledInvocation(req)) && !accessAllowed({ headers: headersOf(req) })) {
    return new Response(JSON.stringify({ error: 'Access code required.' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    })
  }
  // Refresh the stored list snapshot first so cold starts read current lists from Netlify Blobs.
  const snapshot = await refreshListSnapshot().catch((error: unknown) => ({ error: error instanceof Error ? error.message : 'refresh failed' }))
  const result = await runWatch({ trigger: 'schedule' })
  return new Response(JSON.stringify({ ok: true, changed: result.changed, screened: result.rescreen?.screened ?? 0, snapshot }), {
    headers: { 'Content-Type': 'application/json' },
  })
}

export const config = {
  schedule: '0 10 * * *',
}
