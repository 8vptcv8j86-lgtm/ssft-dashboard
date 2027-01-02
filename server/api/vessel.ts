import { requireAccess } from '../../lib/access.js'
import { parseBody } from '../../lib/http.js'
import { parseOwnershipText } from '../../lib/ownership.js'
import { checkVesselAndOwnership } from '../../lib/vesselCheck.js'

type Req = { method?: string; body?: unknown; headers?: Record<string, string | string[] | undefined> }
type Res = { status: (code: number) => Res; json: (body: unknown) => void; setHeader: (name: string, value: string) => void }

export default async function handler(req: Req, res: Res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') {
    res.status(204).json({})
    return
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'POST vessel and ownership fields to /api/vessel.' })
    return
  }
  if (!requireAccess(req, res)) return
  try {
    const body = parseBody(req.body)
    const stakes = Array.isArray(body.ownershipStakes)
      ? body.ownershipStakes
      : typeof body.ownershipText === 'string'
        ? parseOwnershipText(body.ownershipText)
        : []
    const result = await checkVesselAndOwnership(body.manifest || body, { ownershipStakes: stakes })
    res.status(200).json(result)
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Vessel check failed.' })
  }
}
