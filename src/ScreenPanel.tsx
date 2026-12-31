import { useState } from 'react'
import { SAMPLE_MANIFESTS } from '../lib/samples.js'
import type { ListSourceInfo, ReviewStatus, ScreeningReport } from '../lib/types'

function Pill({ status }: { status: ReviewStatus | string }) {
  const cls =
    status === 'Clear' ? 'pill pill-clear' : status === 'Blocked' ? 'pill pill-block' : 'pill pill-review'
  return <span className={cls}>{status}</span>
}

export default function ScreenPanel({
  lists,
  listsLoading,
  onReport,
}: {
  lists: ListSourceInfo[]
  listsLoading: boolean
  onReport: (report: ScreeningReport, elapsedMs: number) => void
}) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [report, setReport] = useState<ScreeningReport | null>(null)

  const runScreen = async (payload: string) => {
    setBusy(true)
    setError('')
    const started = performance.now()
    try {
      const response = await fetch('/api/screen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: payload }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Screening failed.')
      const next = body as ScreeningReport
      setReport(next)
      onReport(next, Math.round(performance.now() - started))
    } catch (err) {
      setReport(null)
      setError(err instanceof Error ? err.message : 'Screening failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      <div className="card">
        <h2>Live screening</h2>
        <p className="muted" style={{ marginTop: 8 }}>
          Paste or upload a CSV or JSON manifest. Results use official OFAC and Trade.gov lists and
          feed the dashboard widgets for this session.
        </p>
      </div>

      {listsLoading && (
        <div className="card loading-card">
          <h2>Loading official lists</h2>
          <div className="skeleton" />
          <div className="skeleton" style={{ width: '80%' }} />
          <p className="muted">First load can take about 10 seconds while the free list files download.</p>
        </div>
      )}

      <div className="card stack">
        <h2>One-click samples</h2>
        {SAMPLE_MANIFESTS.map((sample) => (
          <button
            key={sample.id}
            type="button"
            className="sample-btn"
            disabled={busy}
            onClick={() => {
              const payload = JSON.stringify(sample.manifest, null, 2)
              setText(payload)
              void runScreen(payload)
            }}
          >
            <strong>{sample.label}</strong>
            <div className="muted">{sample.summary}</div>
          </button>
        ))}
      </div>

      <div className="card stack">
        <h2>Manifest CSV or JSON</h2>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={8}
          style={{ width: '100%', border: '1px solid #e6ebf1', borderRadius: 10, padding: 10 }}
        />
        <input
          type="file"
          accept=".csv,.json,text/csv,application/json"
          onChange={async (event) => {
            const file = event.target.files?.[0]
            if (file) setText(await file.text())
          }}
        />
        <button className="btn" type="button" disabled={busy} onClick={() => void runScreen(text)}>
          {busy ? 'Screening…' : 'Run screening'}
        </button>
        {error && <p style={{ color: '#b91c1c', margin: 0 }}>{error}</p>}
      </div>

      {lists.length > 0 && (
        <div className="card">
          <h2>Lists loaded</h2>
          <ul className="muted">
            {lists.map((source) => (
              <li key={source.id}>
                {source.name}: {source.ok ? `${source.recordCount.toLocaleString()} names, as of ${source.asOf}` : source.error}
              </li>
            ))}
          </ul>
        </div>
      )}

      {report && (
        <div className="stack">
          <div className="card" style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
            <div>
              <h2>Live report</h2>
              <strong>{report.manifest.vesselName}</strong>
              <p className="muted">
                {report.manifest.originPort} to {report.manifest.destinationPort}
              </p>
            </div>
            <Pill status={report.overall} />
          </div>
          {report.lines.map((line) => (
            <article key={`${line.check}-${line.flag}`} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <strong>{line.check}</strong>
                <Pill status={line.status} />
              </div>
              <p className="muted">Flag: {line.flag}</p>
              <p>{line.why}</p>
              <p className="muted">Matched: {line.matched}</p>
              <p className="muted">Reviewer note: {line.note}</p>
              <p className="muted">Checked at {line.checkedAt}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
