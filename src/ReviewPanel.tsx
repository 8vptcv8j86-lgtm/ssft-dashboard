import { useEffect, useMemo, useState } from 'react'
import type { ReviewStatus } from '../lib/types'

type QueueItem = {
  id: string
  createdAt: string
  status: string
  overall?: ReviewStatus
  error?: string
  auditId?: string
  signedAuditId?: string
  intake?: {
    sourceType?: string
    warnings?: string[]
    missing?: string[]
    ocrUsed?: boolean
    extractedText?: string
    fields?: Record<string, string>
    snippets?: Record<string, string>
  }
  manifest?: Record<string, string>
  screening?: { overall: ReviewStatus; lines: { check: string; status: ReviewStatus; why: string; matched: string }[] }
  investigation?: {
    summary?: string
    investigations?: {
      partyRole: string
      manifestName: string
      recommendation: string
      reasons: string[]
      listedParty?: Record<string, unknown>
      comparisons?: { field: string; manifest: string; listed: string; result: string }[]
    }[]
  }
  vessel?: {
    overall: ReviewStatus
    findings: { check: string; status: ReviewStatus; why: string; note?: string }[]
    coverage?: Record<string, string>
    ownershipLookup?: { suggestions?: { owner: string; percent: number; blocked: boolean; source: string }[]; notes?: string[]; coverage?: string }
  }
  report?: { html: string; markdown: string }
  signOff?: { reviewerName: string; decision: string; reason: string; signedAt: string }
  reason?: string
}

type WatchState = {
  state?: { lastCheckedAt?: string; lastChangedAt?: string; fingerprint?: string }
  alerts?: { id: string; createdAt: string; reason: string; acknowledged?: boolean; overall?: string; vessel?: string }[]
  email?: string
}

function Pill({ status }: { status: ReviewStatus | string }) {
  const cls =
    status === 'Clear' ? 'pill pill-clear' : status === 'Blocked' ? 'pill pill-block' : status === 'Not checked' ? 'pill pill-muted' : 'pill pill-review'
  return <span className={cls}>{status}</span>
}

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

async function fileToPayload(file: File) {
  const buffer = await file.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i])
  return {
    filename: file.name,
    mime: file.type,
    contentBase64: btoa(binary),
  }
}

export default function ReviewPanel() {
  const [corrections, setCorrections] = useState<Record<string, string>>({})
  const [text, setText] = useState('')
  const [owner, setOwner] = useState('')
  const [manager, setManager] = useState('')
  const [ownershipText, setOwnershipText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [reviewerName, setReviewerName] = useState('')
  const [decision, setDecision] = useState('Hold / Escalate')
  const [reason, setReason] = useState('')
  const [watch, setWatch] = useState<WatchState | null>(null)
  const [auditJson, setAuditJson] = useState('')
  const [timerRunning, setTimerRunning] = useState(false)
  const [timerStartedAt, setTimerStartedAt] = useState<number | null>(null)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [reportTimes, setReportTimes] = useState<Record<string, number>>({})
  const reportOpenedAt = useMemo(() => Date.now(), [selectedId])

  const selected = useMemo(() => queue.find((item) => item.id === selectedId) || queue[0] || null, [queue, selectedId])

  const refresh = async () => {
    const [queueRes, watchRes] = await Promise.all([
      fetch('/api/queue', { credentials: 'include' }),
      fetch('/api/watch', { credentials: 'include' }),
    ])
    const queueBody = await queueRes.json()
    const watchBody = await watchRes.json()
    setQueue(queueBody.items || [])
    setWatch(watchBody)
  }

  useEffect(() => {
    void refresh().catch(() => {})
  }, [])

  useEffect(() => {
    if (!timerRunning || timerStartedAt == null) return
    const id = window.setInterval(() => setElapsedMs(Date.now() - timerStartedAt), 250)
    return () => window.clearInterval(id)
  }, [timerRunning, timerStartedAt])

  useEffect(() => {
    return () => {
      if (!selectedId) return
      const spent = Date.now() - reportOpenedAt
      setReportTimes((prev) => ({ ...prev, [selectedId]: (prev[selectedId] || 0) + spent }))
    }
  }, [selectedId, reportOpenedAt])

  const parseStakes = () =>
    ownershipText
      .split(/\n/)
      .map((line) => {
        const match = line.match(/^\s*(.+?)\s*[-,:]\s*(\d+(?:\.\d+)?)\s*%?\s*(blocked|listed|sdn)?/i)
        if (!match) return null
        return { owner: match[1].trim(), percent: Number(match[2]), blocked: Boolean(match[3]) }
      })
      .filter(Boolean)

  const runPipeline = async (payload: Record<string, unknown>) => {
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/pipeline', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          vesselOwner: owner,
          vesselManager: manager,
          ownershipStakes: parseStakes(),
        }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Review pipeline failed.')
      await refresh()
      setSelectedId(body.id)
      setCorrections({})
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Review pipeline failed.')
    } finally {
      setBusy(false)
    }
  }

  const signOff = async () => {
    if (!selected) return
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/queue', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: selected.id, reviewerName, decision, reason }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Sign-off failed.')
      await refresh()
      setSelectedId(body.id)
      setCorrections({})
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-off failed.')
    } finally {
      setBusy(false)
    }
  }

  const loadAudit = async (id: string) => {
    const response = await fetch('/api/audit?id=' + encodeURIComponent(id), { credentials: 'include' })
    const body = await response.json()
    if (!response.ok) throw new Error(body.error || 'Could not load audit record.')
    setAuditJson(JSON.stringify(body, null, 2))
    return body
  }

  return (
    <div className="stack">
      <div className="card">
        <div className="card-head">
          <h2>Review pipeline</h2>
          <span className="tag tag-live">Six agents</span>
        </div>
        <p className="muted" style={{ marginTop: 8 }}>
          Intake reads the file, screening checks the official lists, the hit investigator compares identifiers, vessel and ownership checks run, and a finished report waits here for your sign-off. A person always makes the final call.
        </p>
        <p className="guardrail-notice" style={{ marginTop: 8 }}>
          Screening support, not legal advice. This queue does not clear a shipment, give a customs determination, or replace a person&apos;s decision.
        </p>
      </div>

      <div className="card stack">
        <div className="card-head">
          <h2>10-manifest review timer</h2>
          <span className="tag tag-sample">{timerRunning ? 'Running' : 'Stopped'}</span>
        </div>
        <p className="muted">Start the timer, open each queued report, sign off, then stop. Elapsed time and time spent on the open report are shown here.</p>
        <p><strong>Elapsed:</strong> {(elapsedMs / 1000).toFixed(1)}s</p>
        {selected && <p className="muted">Current report so far: {(((reportTimes[selected.id] || 0) + (Date.now() - reportOpenedAt)) / 1000).toFixed(1)}s</p>}
        <div className="download-row">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setTimerStartedAt(Date.now() - elapsedMs)
              setTimerRunning(true)
            }}
          >
            Start timer
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              if (timerStartedAt != null) setElapsedMs(Date.now() - timerStartedAt)
              setTimerRunning(false)
            }}
          >
            Stop timer
          </button>
        </div>
        {Object.keys(reportTimes).length > 0 && (
          <ul className="muted">
            {Object.entries(reportTimes).map(([id, ms]) => (
              <li key={id}>{id}: {(ms / 1000).toFixed(1)}s</li>
            ))}
          </ul>
        )}
      </div>

      <div className="card stack">
        <h2>1. Intake</h2>
        <p className="muted">Upload a PDF bill of lading, scanned manifest, email, CSV, JSON, or spreadsheet. OCR runs when a PDF or image has no usable text.</p>
        <textarea
          rows={7}
          className="manifest-input"
          placeholder="Paste a messy bill of lading, email, CSV, or JSON manifest"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <input
          type="file"
          className="file-input"
          accept=".pdf,.csv,.json,.txt,.eml,.xlsx,.xls,.png,.jpg,.jpeg,.webp,application/pdf,text/csv,application/json,image/*"
          onChange={async (event) => {
            const file = event.target.files?.[0]
            if (!file) return
            if (/\.(txt|csv|json|eml)$/i.test(file.name) || file.type.startsWith('text/')) {
              setText(await file.text())
              return
            }
            await runPipeline(await fileToPayload(file))
          }}
        />
        <div className="contact-grid">
          <label className="field-label">
            <span>Vessel owner (optional)</span>
            <input className="text-input" value={owner} onChange={(e) => setOwner(e.target.value)} />
          </label>
          <label className="field-label">
            <span>Vessel manager (optional)</span>
            <input className="text-input" value={manager} onChange={(e) => setManager(e.target.value)} />
          </label>
        </div>
        <label className="field-label">
          <span>Ownership stakes for the 50% rule, one per line, e.g. Blocked Person - 30% blocked</span>
          <textarea
            rows={3}
            className="manifest-input"
            value={ownershipText}
            onChange={(e) => setOwnershipText(e.target.value)}
            placeholder={'Listed Owner A - 30% blocked\nListed Owner B - 25% blocked'}
          />
        </label>
        <p className="muted">
          Coverage: missing owner, manager, or ownership percentages do not by themselves turn a screening-clean shipment into Needs review. Free ownership suggestions come from GLEIF LEI Level 2 parents (CC0), OFAC/Trade.gov remarks, and optional UK Companies House PSC data if COMPANIES_HOUSE_API_KEY is set. Those sources often lack exact percentages, so reviewer-entered stakes still decide the 50% rule. IMO numbers are checked against OFAC/Trade.gov and the free Sanctioned Vessels compilation. There is no live commercial ship registry lookup.
        </p>
        <button type="button" className="btn" disabled={busy || !text.trim()} onClick={() => void runPipeline({ text, filename: 'pasted.txt' })}>
          {busy ? 'Running intake, screening, investigator, and vessel checks…' : 'Run review pipeline'}
        </button>
        {error && <p style={{ color: '#b91c1c', margin: 0 }}>{error}</p>}
      </div>

      <div className="card stack">
        <div className="card-head">
          <h2>6. Review queue</h2>
          <button type="button" className="btn btn-secondary" onClick={() => void refresh()}>Refresh</button>
        </div>
        {queue.length === 0 ? (
          <p className="muted">No manifests are waiting. Run the pipeline to create the first report.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Vessel</th>
                  <th>Status</th>
                  <th>Queue</th>
                </tr>
              </thead>
              <tbody>
                {queue.map((item) => (
                  <tr key={item.id} className={selected?.id === item.id ? 'queue-row-active' : ''} onClick={() => setSelectedId(item.id)}>
                    <td>{item.createdAt.slice(0, 16).replace('T', ' ')}</td>
                    <td>{item.manifest?.vesselName || item.intake?.fields?.vesselName || 'Intake incomplete'}</td>
                    <td>{item.overall ? <Pill status={item.overall} /> : '—'}</td>
                    <td>{item.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selected && (
        <div className="stack">
          <div className="card stack">
            <div className="report-head">
              <div>
                <h2>Finished report</h2>
                <p className="muted" style={{ margin: '4px 0 0' }}>{selected.manifest?.originPort} to {selected.manifest?.destinationPort}</p>
              </div>
              {selected.overall && <Pill status={selected.overall} />}
            </div>
            {selected.reason && <p className="muted">{selected.reason}</p>}
            {selected.error && <p>{selected.error}</p>}
            {selected.intake?.warnings?.length ? (
              <div className="guardrail-notice">{selected.intake.warnings.join(' ')}</div>
            ) : null}
            {selected.intake?.ocrUsed && <p className="muted">OCR was used to read this file.</p>}
            {selected.intake?.fields && (
              <div>
                <strong>Extracted fields and source text</strong>
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr><th>Field</th><th>Value</th><th>Source snippet</th></tr>
                    </thead>
                    <tbody>
                      {['vesselName', 'imo', 'shipper', 'consignee', 'notifyParty', 'originPort', 'destinationPort', 'cargo'].map((key) => (
                        <tr key={key}>
                          <td>{key}</td>
                          <td>
                            <input
                              className="text-input"
                              value={corrections[key] ?? selected.intake?.fields?.[key] ?? selected.manifest?.[key] ?? ''}
                              onChange={(event) => setCorrections((prev) => ({ ...prev, [key]: event.target.value }))}
                            />
                          </td>
                          <td className="muted">{selected.intake?.snippets?.[key] || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={busy}
                  onClick={() => void runPipeline({
                    text: selected.intake?.extractedText || '',
                    corrections: { ...(selected.intake?.fields || {}), ...corrections },
                    manifest: undefined,
                  })}
                >
                  Re-run with corrected fields
                </button>
              </div>
            )}
            {selected.screening && (
              <div>
                <strong>Screening hits</strong>
                <ul className="muted">
                  {selected.screening.lines.filter((line) => line.status !== 'Clear').map((line) => (
                    <li key={line.check}><strong>{line.check}:</strong> {line.why}</li>
                  ))}
                  {selected.screening.lines.every((line) => line.status === 'Clear') && <li>No screening hits.</li>}
                </ul>
              </div>
            )}
          </div>

          <div className="card stack">
            <h2>2. Hit investigator</h2>
            <p className="muted">{selected.investigation?.summary || 'No investigation yet.'}</p>
            {(selected.investigation?.investigations || []).map((item) => (
              <div key={item.partyRole + item.manifestName} className="hit-box">
                <div className="line-head">
                  <strong>{item.partyRole}: {item.manifestName}</strong>
                  <span className="tag tag-sample">{item.recommendation}</span>
                </div>
                <p className="muted">{item.reasons.join(' ')}</p>
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr><th>Field</th><th>Manifest</th><th>Listed party</th><th>Compare</th></tr>
                    </thead>
                    <tbody>
                      {(item.comparisons || []).map((row) => (
                        <tr key={row.field}>
                          <td>{row.field}</td>
                          <td>{row.manifest}</td>
                          <td>{row.listed}</td>
                          <td>{row.result}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>

          <div className="card stack">
            <h2>3. Vessel and ownership</h2>
            {(selected.vessel?.findings || []).map((line) => (
              <div key={line.check} className="line-head">
                <div>
                  <strong>{line.check}</strong>
                  <p className="muted" style={{ margin: '4px 0 0' }}>{line.why}</p>
                </div>
                <Pill status={line.status} />
              </div>
            ))}
            {selected.vessel?.coverage && (
              <p className="muted">{selected.vessel.coverage.ownership} {selected.vessel.coverage.registry}</p>
            )}
            {(selected.vessel?.ownershipLookup?.suggestions || []).length > 0 && (
              <div>
                <strong>Suggested ownership</strong>
                <ul className="muted">
                  {(selected.vessel?.ownershipLookup?.suggestions || []).map((row) => (
                    <li key={row.owner + row.source}>{row.owner}{row.percent ? ` · ${row.percent}%` : ' · percent unknown'}{row.blocked ? ' · listed/blocked name' : ''} — {row.source}</li>
                  ))}
                </ul>
              </div>
            )}
            {selected.vessel?.ownershipLookup?.coverage && <p className="muted">{selected.vessel.ownershipLookup.coverage}</p>}
          </div>

          <div className="card stack">
            <h2>5. Audit file</h2>
            <p className="muted">Each screening stores list versions, inputs, hits, investigator notes, and later the human sign-off. The SHA-256 hash makes later edits detectable.</p>
            <div className="download-row">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!selected.auditId}
                onClick={async () => {
                  const record = await loadAudit(selected.signedAuditId || selected.auditId || '')
                  downloadFile(record.id + '.json', JSON.stringify(record, null, 2), 'application/json')
                }}
              >
                Download JSON
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!selected.auditId}
                onClick={async () => {
                  const record = await loadAudit(selected.signedAuditId || selected.auditId || '')
                  downloadFile(record.id + '.html', record.html, 'text/html;charset=utf-8')
                }}
              >
                Download printable HTML
              </button>
            </div>
            {auditJson && <pre className="audit-pre">{auditJson}</pre>}
          </div>

          <div className="card stack">
            <h2>Human sign-off</h2>
            {selected.signOff ? (
              <p>Signed by {selected.signOff.reviewerName} on {selected.signOff.signedAt}: {selected.signOff.decision}. {selected.signOff.reason}</p>
            ) : (
              <>
                <label className="field-label"><span>Reviewer name</span><input className="text-input" value={reviewerName} onChange={(e) => setReviewerName(e.target.value)} /></label>
                <label className="field-label">
                  <span>Decision</span>
                  <select className="text-input" value={decision} onChange={(e) => setDecision(e.target.value)}>
                    <option>Hold / Escalate</option>
                    <option>Cleared after verification</option>
                    <option>Likely false match, keep monitoring</option>
                  </select>
                </label>
                <label className="field-label"><span>Reason (required for the audit file)</span><textarea className="manifest-input" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
                <button type="button" className="btn" disabled={busy} onClick={() => void signOff()}>Record sign-off</button>
              </>
            )}
          </div>
        </div>
      )}

      <div className="card stack">
        <div className="card-head">
          <h2>4. Watch agent</h2>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              try {
                const response = await fetch('/api/watch', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ forceRescreen: true }) })
                const body = await response.json().catch(() => ({}))
                if (!response.ok) throw new Error(body.error || 'Watch run failed.')
                await refresh()
                if (body.rescreen?.queued) {
                  await new Promise((resolve) => setTimeout(resolve, 4000))
                  await refresh()
                }
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Watch run failed.')
              } finally {
                setBusy(false)
              }
            }}
          >
            Check lists and re-screen stored manifests
          </button>
        </div>
        <p className="muted">
          A daily Netlify scheduled function compares list dates and hashes. If a list changed, every stored manifest is screened again and an alert appears here.
          {watch?.email ? ' ' + watch.email : ''}
        </p>
        <p className="muted">Last check: {watch?.state?.lastCheckedAt || 'not yet run'} · Last list change: {watch?.state?.lastChangedAt || 'none recorded'}</p>
        {(watch?.alerts || []).length === 0 ? (
          <p className="muted">No watch alerts.</p>
        ) : (
          <ul className="alerts-list">
            {(watch?.alerts || []).map((alert) => (
              <li key={alert.id}>
                <strong>{alert.vessel || 'List update'}</strong>
                <p className="muted">{alert.reason} {alert.acknowledged ? '(acknowledged)' : ''}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
