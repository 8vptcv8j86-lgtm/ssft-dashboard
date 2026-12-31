import { parseManifestText } from '../lib/parseManifest.js'
import { screenManifest } from '../lib/screen.js'
import type { ManifestInput } from '../lib/types'

type Req = {
  method?: string
  body?: unknown
}

type Res = {
  status: (code: number) => Res
  json: (body: unknown) => void
  setHeader: (name: string, value: string) => void
}

function readManifest(body: unknown): ManifestInput {
  if (!body) throw new Error('Send a manifest JSON body.')
  if (typeof body === 'string') return parseManifestText(body)
  if (typeof body === 'object' && body && 'text' in body && typeof (body as { text: unknown }).text === 'string') {
    return parseManifestText((body as { text: string }).text)
  }
  return parseManifestText(JSON.stringify(body))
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

  try {
    const manifest = readManifest(req.body)
    const report = await screenManifest(manifest)
    res.status(200).json(report)
  } catch (error) {
    res.status(400).json({
      error: error instanceof Error ? error.message : 'Screening failed.',
    })
  }
}
