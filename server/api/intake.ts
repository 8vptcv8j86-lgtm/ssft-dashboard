import { requireAccess } from '../../lib/access.js'
import { checkRateLimit, redactPii } from '../../lib/guardrails.js'
import { getIp, parseBody } from '../../lib/http.js'
import { intakeDocument } from '../../lib/intake.js'

type Req = { method?: string; body?: unknown; headers?: Record<string, string | string[] | undefined> }
type Res = { status: (code: number) => Res; json: (body: unknown) => void; setHeader: (name: string, value: string) => void }

export default async function handler(req: Req, res: Res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') {
    res.status(204).json({})
    return
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'POST a file or text to /api/intake.' })
    return
  }
  if (!requireAccess(req, res)) return
  const rate = checkRateLimit(getIp(req), 'intake')
  if (!rate.allowed) {
    res.status(429).json({ error: 'Rate limit exceeded. Please wait a minute and try again.' })
    return
  }
  try {
    const body = parseBody(req.body)
    const result = await intakeDocument(body)
    res.status(200).json(result)
  } catch (error) {
    console.error('Intake endpoint error:', redactPii(error instanceof Error ? error.message : String(error)))
    res.status(400).json({ error: error instanceof Error ? error.message : 'Intake failed.' })
  }
}
