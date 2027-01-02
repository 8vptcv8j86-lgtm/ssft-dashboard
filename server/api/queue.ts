import { requireAccess } from '../../lib/access.js'
import { listQueue, loadQueueItem, signOffQueueItem } from '../../lib/pipeline.js'
import { parseBody } from '../../lib/http.js'

type Req = { method?: string; body?: unknown; query?: { id?: string }; headers?: Record<string, string | string[] | undefined> }
type Res = { status: (code: number) => Res; json: (body: unknown) => void; setHeader: (name: string, value: string) => void }

export default async function handler(req: Req, res: Res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') {
    res.status(204).json({})
    return
  }
  if (!requireAccess(req, res)) return
  try {
    if (req.method === 'GET') {
      if (req.query?.id) {
        const item = await loadQueueItem(req.query.id)
        if (!item) {
          res.status(404).json({ error: 'Queue item not found.' })
          return
        }
        res.status(200).json(item)
        return
      }
      res.status(200).json({ items: await listQueue() })
      return
    }
    if (req.method === 'POST') {
      const body = parseBody(req.body)
      const item = await signOffQueueItem(String(body.id || ''), body)
      res.status(200).json(item)
      return
    }
    res.status(405).json({ error: 'GET the review queue or POST a sign-off.' })
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Queue request failed.' })
  }
}
