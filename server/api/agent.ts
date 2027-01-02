import { runComplianceAgent } from '../../lib/agent.js'
import { redactPii } from '../../lib/guardrails.js'

type Req = {
  method?: string
  body?: unknown
  headers?: Record<string, string | string[] | undefined>
}

type Res = {
  status: (code: number) => Res
  json: (body: unknown) => void
  setHeader: (name: string, value: string) => void
}

function getIp(req: Req): string {
  const h = req.headers || {}
  const forwarded = h['x-nf-client-connection-ip'] || h['x-forwarded-for'] || h['x-real-ip']
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded
  return raw ? String(raw).split(',')[0].trim() : 'unknown'
}

export default async function handler(req: Req, res: Res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') {
    res.status(204).json({})
    return
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'POST a message and optional manifestText to /api/agent.' })
    return
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body as Record<string, unknown> | null)
    const message = typeof body?.message === 'string' ? body.message : ''
    const manifestText = typeof body?.manifestText === 'string' ? body.manifestText : ''
    const result = await runComplianceAgent({
      message,
      manifestText,
      ip: getIp(req),
    })
    res.status(result.statusCode || 200).json(result)
  } catch (error) {
    console.error('Agent endpoint error:', redactPii(error instanceof Error ? error.message : String(error)))
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Compliance agent request failed.',
    })
  }
}
