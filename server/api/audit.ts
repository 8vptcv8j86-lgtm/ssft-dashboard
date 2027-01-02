import { requireAccess } from '../../lib/access.js'
import { listAuditRecords, loadAuditRecord, verifyAuditRecord } from '../../lib/audit.js'

type Req = { method?: string; query?: { id?: string; format?: string }; headers?: Record<string, string | string[] | undefined> }
type Res = { status: (code: number) => Res; json: (body: unknown) => void; setHeader: (name: string, value: string) => void }

export default async function handler(req: Req, res: Res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ error: 'GET an audit record.' })
    return
  }
  if (!requireAccess(req, res)) return
  try {
    if (!req.query?.id) {
      res.status(200).json({ items: await listAuditRecords() })
      return
    }
    const record = await loadAuditRecord(req.query.id)
    if (!record) {
      res.status(404).json({ error: 'Audit record not found.' })
      return
    }
    const verified = verifyAuditRecord(record)
    res.status(200).json({ ...record, verified })
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Could not load the audit record.' })
  }
}
