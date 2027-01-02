import { useState } from 'react'
import { SAMPLE_MANIFESTS } from '../lib/samples.js'
import type { ListSourceInfo, ReviewStatus, ScreeningReport } from '../lib/types'

type ContactFields = {
  shipperPhone: string
  shipperEmail: string
  shipperAddress: string
  consigneePhone: string
  consigneeEmail: string
  consigneeAddress: string
  notifyPartyPhone: string
  notifyPartyEmail: string
  notifyPartyAddress: string
}

const EMPTY_CONTACTS: ContactFields = {
  shipperPhone: '',
  shipperEmail: '',
  shipperAddress: '',
  consigneePhone: '',
  consigneeEmail: '',
  consigneeAddress: '',
  notifyPartyPhone: '',
  notifyPartyEmail: '',
  notifyPartyAddress: '',
}

const PARTY_CONTACT_GROUPS: {
  label: string
  phoneKey: keyof ContactFields
  emailKey: keyof ContactFields
  addressKey: keyof ContactFields
}[] = [
  { label: 'Shipper', phoneKey: 'shipperPhone', emailKey: 'shipperEmail', addressKey: 'shipperAddress' },
  { label: 'Consignee', phoneKey: 'consigneePhone', emailKey: 'consigneeEmail', addressKey: 'consigneeAddress' },
  { label: 'Notify party', phoneKey: 'notifyPartyPhone', emailKey: 'notifyPartyEmail', addressKey: 'notifyPartyAddress' },
]

function Pill({ status }: { status: ReviewStatus | string }) {
  const cls =
    status === 'Clear' ? 'pill pill-clear' : status === 'Blocked' ? 'pill pill-block' : status === 'Not checked' ? 'pill pill-muted' : 'pill pill-review'
  return <span className={cls}>{status}</span>
}

function mergeContactsIntoPayload(rawText: string, contacts: ContactFields): string {
  const active = Object.entries(contacts).filter(([, v]) => v.trim().length > 0)
  const trimmed = rawText.trim()
  if (!active.length) return trimmed
  if (!trimmed) {
    const clean = SAMPLE_MANIFESTS.find((s) => s.id === 'clean')?.manifest ?? SAMPLE_MANIFESTS[0].manifest
    const merged: Record<string, unknown> = { ...clean }
    for (const [k, v] of active) merged[k] = v.trim()
    return JSON.stringify(merged, null, 2)
  }
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed)
      const row = Array.isArray(parsed) ? { ...(parsed[0] || {}) } : { ...parsed }
      for (const [k, v] of active) row[k] = v.trim()
      return JSON.stringify(row, null, 2)
    } catch {
      return trimmed
    }
  }
  // CSV payload: append non-empty contact columns to header and first data row.
  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0)
  if (lines.length >= 2) {
    const esc = (v: string) => (/[,"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
    const extraHeaders = active.map(([k]) => k).join(',')
    const extraValues = active.map(([, v]) => esc(v.trim())).join(',')
    return [lines[0] + ',' + extraHeaders, lines[1] + ',' + extraValues, ...lines.slice(2)].join('\n')
  }
  return trimmed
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
  const [contacts, setContacts] = useState<ContactFields>(EMPTY_CONTACTS)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [report, setReport] = useState<ScreeningReport | null>(null)

  const updateContact = (key: keyof ContactFields, value: string) => {
    setContacts((prev) => ({ ...prev, [key]: value }))
  }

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
              setContacts(EMPTY_CONTACTS)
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
          className="manifest-input"
          aria-label="Manifest CSV or JSON"
        />
        <input
          type="file"
          className="file-input"
          accept=".csv,.json,text/csv,application/json"
          onChange={async (event) => {
            const file = event.target.files?.[0]
            if (file) setText(await file.text())
          }}
        />
      </div>

      <div className="card stack">
        <div className="card-head">
          <h2>Optional party contacts</h2>
          <span className="muted">Phone, email &amp; address</span>
        </div>
        <p className="muted" style={{ margin: 0 }}>
          Screen phone numbers, email addresses, and street addresses against OFAC and Trade.gov identifiers even when a company uses a new name.
        </p>
        <div className="contact-groups">
          {PARTY_CONTACT_GROUPS.map((group) => (
            <fieldset key={group.label} className="contact-group">
              <legend>{group.label}</legend>
              <div className="contact-grid">
                <label className="field-label">
                  <span>{group.label} phone</span>
                  <input
                    type="tel"
                    className="text-input"
                    placeholder="+86 158 1535 1839"
                    value={contacts[group.phoneKey]}
                    onChange={(event) => updateContact(group.phoneKey, event.target.value)}
                  />
                </label>
                <label className="field-label">
                  <span>{group.label} email</span>
                  <input
                    type="email"
                    className="text-input"
                    placeholder="name@company.com"
                    value={contacts[group.emailKey]}
                    onChange={(event) => updateContact(group.emailKey, event.target.value)}
                  />
                </label>
                <label className="field-label field-label-wide">
                  <span>{group.label} address</span>
                  <input
                    type="text"
                    className="text-input"
                    placeholder="Street, city, country"
                    value={contacts[group.addressKey]}
                    onChange={(event) => updateContact(group.addressKey, event.target.value)}
                  />
                </label>
              </div>
            </fieldset>
          ))}
        </div>
        <button
          className="btn"
          type="button"
          disabled={busy}
          onClick={() => {
            const payload = mergeContactsIntoPayload(text, contacts)
            if (payload !== text) setText(payload)
            void runScreen(payload)
          }}
        >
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
          <div className="card report-head">
            <div style={{ minWidth: 0 }}>
              <h2>Live report</h2>
              <strong>{report.manifest.vesselName}</strong>
              <p className="muted">
                {report.manifest.originPort} to {report.manifest.destinationPort}
              </p>
            </div>
            <Pill status={report.overall} />
          </div>
          {report.reason && <p className="muted">{report.reason}</p>}
          {report.lines.map((line, index) => (
            <article key={`${line.check}-${line.flag}-${index}`} className="card">
              <div className="line-head">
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
