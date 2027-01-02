import { configuredCode, cookieHeader, loginRateLimit, safeEqual } from '../../lib/access.js'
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
    res.status(405).json({ error: 'POST the owner access code.' })
    return
  }
  const rate = loginRateLimit(req)
  if (!rate.allowed) {
    res.status(429).json({ error: 'Too many access-code tries. Wait 15 minutes and try again.' })
    return
  }
  const expected = configuredCode()
  if (!expected) {
    res.status(401).json({ error: 'Access code required.' })
    return
  }
  const body = parseBody(req.body)
  const presented = String(body.code ?? body.accessCode ?? '')
  if (!presented || !safeEqual(presented, expected)) {
    res.status(401).json({ error: 'Access code required.' })
    return
  }
  res.setHeader('Set-Cookie', cookieHeader(expected))
  res.status(200).json({ ok: true })
}
