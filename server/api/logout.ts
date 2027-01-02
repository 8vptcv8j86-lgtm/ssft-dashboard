import { clearCookieHeader } from '../../lib/access.js'

type Req = { method?: string }
type Res = { status: (code: number) => Res; json: (body: unknown) => void; setHeader: (name: string, value: string) => void }

export default async function handler(req: Req, res: Res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') {
    res.status(204).json({})
    return
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'POST to sign out.' })
    return
  }
  res.setHeader('Set-Cookie', clearCookieHeader())
  res.status(200).json({ ok: true })
}
