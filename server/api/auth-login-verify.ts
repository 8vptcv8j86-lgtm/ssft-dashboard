import { configuredCode, cookieHeader } from '../../lib/access.js'
import { verifyAuthentication } from '../../lib/passkey.js'
import { parseBody } from '../../lib/http.js'

type Req = { method?: string; body?: unknown; headers?: Record<string, string | string[] | undefined> }
type Res = { status: (code: number) => Res; json: (body: unknown) => void; setHeader: (name: string, value: string) => void }

export default async function handler(req: Req, res: Res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') {
    res.status(204).json({})
    return
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'POST the passkey sign-in response.' })
    return
  }
  const expected = configuredCode()
  if (!expected) {
    res.status(401).json({ error: 'Access code required.' })
    return
  }
  try {
    const body = parseBody(req.body)
    await verifyAuthentication(req, body.credential || body)
    res.setHeader('Set-Cookie', cookieHeader(expected))
    res.status(200).json({ ok: true })
  } catch (error) {
    res.status(401).json({ error: error instanceof Error ? error.message : 'Passkey sign-in failed.' })
  }
}
