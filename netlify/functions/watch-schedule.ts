import { runWatch } from '../../lib/watch.js'

export default async () => {
  const result = await runWatch({ trigger: 'schedule' })
  return new Response(JSON.stringify({ ok: true, changed: result.changed, screened: result.rescreen?.screened ?? 0 }), {
    headers: { 'Content-Type': 'application/json' },
  })
}

export const config = {
  schedule: '0 10 * * *',
}
