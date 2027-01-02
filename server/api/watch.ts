import { requireAccess } from '../../lib/access.js'
import { emailConfigured } from '../../lib/email.js'
import { acknowledgeAlert, listAlerts, loadWatchState, runWatch } from '../../lib/watch.js'
import { parseBody } from '../../lib/http.js'

type Req = { method?: string; body?: unknown; query?: { run?: string }; headers?: Record<string, string | string[] | undefined> }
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
      res.status(200).json({
        state: await loadWatchState(),
        alerts: await listAlerts(),
        email: emailConfigured()
          ? 'Watch alerts are also emailed to WATCH_ALERT_EMAIL through Resend.'
          : 'No email key is configured, so watch alerts stay in the dashboard.',
      })
      return
    }
    if (req.method === 'POST') {
      const body = parseBody(req.body)
      if (body.acknowledgeId) {
        res.status(200).json(await acknowledgeAlert(String(body.acknowledgeId)))
        return
      }
      const result = await runWatch({ forceRescreen: Boolean(body.forceRescreen), trigger: 'manual' })
      res.status(200).json(result)
      return
    }
    res.status(405).json({ error: 'GET watch status or POST to run the watch agent.' })
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Watch request failed.' })
  }
}
