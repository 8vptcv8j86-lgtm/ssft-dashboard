import { enrollmentAllowed, registrationOptions } from '../../lib/passkey.js'

type Req = { method?: string; headers?: Record<string, string | string[] | undefined> }
type Res = { status: (code: number) => Res; json: (body: unknown) => void; setHeader: (name: string, value: string) => void }

export default async function handler(req: Req, res: Res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') {
    res.status(204).json({})
    return
  }
  if (req.method !== 'POST' && req.method !== 'GET') {
    res.status(405).json({ error: 'Start passkey registration.' })
    return
  }
  if (!(await enrollmentAllowed(req))) {
    res.status(401).json({ error: 'Passkey enrollment is closed.' })
    return
  }
  try {
    res.status(200).json(await registrationOptions(req))
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Could not start passkey registration.' })
  }
}
