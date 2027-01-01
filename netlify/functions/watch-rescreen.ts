import { rescreenStoredManifests } from '../../lib/watch.js'

export default async (req: Request) => {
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
