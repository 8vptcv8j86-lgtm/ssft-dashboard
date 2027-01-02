import { enrollmentAllowed, verifyRegistration } from '../../lib/passkey.js'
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
    res.status(405).json({ error: 'POST the passkey registration response.' })
    return
  }
  if (!(await enrollmentAllowed(req))) {
    res.status(401).json({ error: 'Passkey enrollment is closed.' })
    return
  }
  try {
    const body = parseBody(req.body)
    await verifyRegistration(req, body.credential || body)
    res.status(200).json({ ok: true })
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Passkey registration failed.' })
  }
}
