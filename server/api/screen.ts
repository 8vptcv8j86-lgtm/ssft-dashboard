import { checkRateLimit, redactPii, validateUpload } from '../../lib/guardrails.js'
import { parseManifestText } from '../../lib/parseManifest.js'
import { screenManifest } from '../../lib/screen.js'
import type { ManifestInput } from '../../lib/types'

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

function readManifest(body: unknown): ManifestInput {
  if (!body) throw new Error('Send a manifest JSON body.')
  const rawText =
    typeof body === 'string'
      ? body
      : typeof body === 'object' && body && 'text' in body && typeof (body as { text: unknown }).text === 'string'
        ? (body as { text: string }).text
        : JSON.stringify(body)
  const check = validateUpload(rawText)
  if (!check.ok) throw new Error(check.error)
  return parseManifestText(rawText)
}

export default async function handler(req: Req, res: Res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') {
    res.status(204).json({})
    return
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'POST a manifest to screen.' })
    return
  }

  const rate = checkRateLimit(getIp(req), 'screen')
  if (!rate.allowed) {
    res.status(429).json({ error: 'Rate limit exceeded. Please wait a minute and try again.' })
    return
  }

  try {
    const manifest = readManifest(req.body)
    const report = await screenManifest(manifest)
    res.status(200).json(report)
  } catch (error) {
    console.error('Screen endpoint error:', redactPii(error instanceof Error ? error.message : String(error)))
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Screening failed.',
    })
  }
}
