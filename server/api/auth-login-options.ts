import { authenticationOptions } from '../../lib/passkey.js'

type Req = { method?: string; headers?: Record<string, string | string[] | undefined> }
type Res = { status: (code: number) => Res; json: (body: unknown) => void; setHeader: (name: string, value: string) => void }

export default async function handler(req: Req, res: Res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') {
    res.status(204).json({})
    return
  }
  if (req.method !== 'POST' && req.method !== 'GET') {
    res.status(405).json({ error: 'Start passkey sign-in.' })
    return
  }
  try {
    res.status(200).json(await authenticationOptions(req))
  } catch (error) {
    const status = error && typeof error === 'object' && 'statusCode' in error ? Number(error.statusCode) || 400 : 400
    res.status(status).json({ error: error instanceof Error ? error.message : 'Could not start passkey sign-in.' })
  }
}
