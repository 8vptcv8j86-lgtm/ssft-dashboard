import { configuredCode } from '../../lib/access.js'
import { enrollCodeAccepted, openEnrollWindow } from '../../lib/passkey.js'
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
    res.status(405).json({ error: 'POST the owner access code to open passkey enrollment.' })
    return
  }
  if (!configuredCode() || !enrollCodeAccepted({ ...req, body: parseBody(req.body) })) {
    res.status(401).json({ error: 'Access code required.' })
    return
  }
  const window = await openEnrollWindow()
  res.status(200).json({ ok: true, expiresAt: window.expiresAt })
}
