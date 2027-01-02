import { getLists } from '../../lib/lists.js'

type Req = { method?: string; query?: { refresh?: string } }
type Res = {
  status: (code: number) => Res
  json: (body: unknown) => void
  setHeader: (name: string, value: string) => void
}

export default async function handler(req: Req, res: Res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ error: 'GET list status.' })
    return
  }

  try {
    const lists = await getLists(req.query?.refresh === '1')
    res.status(200).json({
      loadedAt: new Date(lists.loadedAt).toISOString(),
      sources: lists.sources,
    })
  } catch (error) {
    res.status(503).json({
      error: error instanceof Error ? error.message : 'Could not load screening lists.',
    })
  }
}
