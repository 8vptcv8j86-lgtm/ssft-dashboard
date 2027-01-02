import { accessAllowed } from '../../lib/access.js'
import { rescreenStoredManifests } from '../../lib/watch.js'

function headersOf(req: Request) {
  const headers: Record<string, string> = {}
  req.headers.forEach((value, key) => {
    headers[key] = value
  })
  return headers
}

export default async (req: Request) => {
  if (!accessAllowed({ headers: headersOf(req) })) {
    return new Response(JSON.stringify({ error: 'Access code required.' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    })
  }
  let reason = 'Watch re-screen was requested.'
  try {
    const body = await req.json()
    if (body && typeof body.reason === 'string' && body.reason.trim()) reason = body.reason
  } catch {
    // Use the default reason when the background payload is empty.
  }
  const result = await rescreenStoredManifests(reason)
  return new Response(JSON.stringify({ ok: true, screened: result.screened }), {
    headers: { 'Content-Type': 'application/json' },
  })
}

export const config = {
  background: true,
}
