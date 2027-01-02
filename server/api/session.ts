import { requireAccess } from '../../lib/access.js'

type Req = { method?: string; headers?: Record<string, string | string[] | undefined> }
type Res = { status: (code: number) => Res; json: (body: unknown) => void; setHeader: (name: string, value: string) => void }

export default async function handler(req: Req, res: Res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') {
    res.status(204).json({})
    return
  }
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ error: 'GET the owner session.' })
    return
  }
  if (!requireAccess(req, res)) return
  res.status(200).json({ ok: true })
}
