import { enrollWindowOpen, loadCredentials } from '../../lib/passkey.js'
import { accessAllowed } from '../../lib/access.js'

type Req = { method?: string; headers?: Record<string, string | string[] | undefined> }
type Res = { status: (code: number) => Res; json: (body: unknown) => void; setHeader: (name: string, value: string) => void }

export default async function handler(req: Req, res: Res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ error: 'GET passkey status.' })
    return
  }
  const credentials = await loadCredentials()
  res.status(200).json({
    registered: credentials.length > 0,
    enrollOpen: accessAllowed(req) ? await enrollWindowOpen() : false,
  })
}
