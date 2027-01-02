import { useState } from 'react'
import SafeMarkdown from './SafeMarkdown'
import type { ListSourceInfo, ReviewStatus, ScreeningReport } from '../lib/types'

type ReviewReport = {
  overall: ReviewStatus
  checkedAt: string
  route: { originPort: string; destinationPort: string }
  parties: { role: string; name: string; imo?: string; phone?: string; email?: string; address?: string }[]
  hits: {
    check: string
    status: ReviewStatus
    list: string
    program: string
    matchType: string
    reason: string
    matched: string
    note: string
  }[]
  recommendedNextStep: string
  humanSignOff: {
    required: boolean
    reviewerName: string
    date: string
    decision: string
    notes: string
  }
  disclaimer: string
  markdown: string
  html: string
}

type AgentResponse = {
  answer: string
  overall: ReviewStatus | null
  mode: string
  model: string | null
  fallback?: { reason: string; httpStatus?: number; type?: string }
  toolCalls: { name: string; args: Record<string, unknown>; result: unknown }[]
  screening?: ScreeningReport | null
  report?: ReviewReport | null
  guardrails?: {
    outOfScope?: boolean
    injectionNeutralized?: boolean
    conflictDetected?: boolean
    conflictReason?: string
    disclaimerApplied?: boolean
  }
  error?: string
}

const HAVANA_SAMPLE = JSON.stringify(
  {
    vesselName: 'MV Harbor Lantern',
    imo: '9123453',
    shipper: 'Sample Tide Exports',
    consignee: 'Banco Nacional de Cuba, Havana',
    notifyParty: 'Christiansted Sample Brokers',
    originPort: 'USMIA',
    destinationPort: 'USSTX',
    vesselFlag: 'Panama',
    coastwiseQualified: 'unknown',
  },
  null,
  2,
)

const YOULI_SAMPLE = JSON.stringify(
  {
    vesselName: 'MV Sample Star',
    imo: '9234563',
    shipper: 'Huizhou Youli Fushi Co., Ltd',
    shipperEmail: 'yk@yolimachine.com',
    consignee: 'Island Delivery Services',
    notifyParty: 'Christiansted Sample Brokers',
    originPort: 'CNSHA',
    destinationPort: 'USSTX',
    vesselFlag: 'Liberia',
    coastwiseQualified: 'unknown',
  },
  null,
  2,
)

const CLEAN_SAMPLE = JSON.stringify(
  {
    vesselName: 'MV Harbor Lantern',
    imo: '9345673',
    shipper: 'Sample Tide Exports',
    consignee: 'Island Delivery Services',
    notifyParty: 'Christiansted Sample Brokers',
    originPort: 'USMIA',
    destinationPort: 'USSTX',
    vesselFlag: 'Panama',
    coastwiseQualified: 'unknown',
  },
  null,
  2,
)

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

export default function AgentPanel({
  onReport,
}: {
  lists: ListSourceInfo[]
  onReport: (report: ScreeningReport, elapsedMs: number) => void
}) {
  const [message, setMessage] = useState('')
  const [manifestText, setManifestText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<AgentResponse | null>(null)

  const submit = async (nextMessage: string, nextManifest: string) => {
    setBusy(true)
    setError('')
    const started = performance.now()
    try {
      const send = () => fetch('/api/agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: nextMessage, manifestText: nextManifest }),
      })
      let response = await send()
      let body = (await response.json()) as AgentResponse
      // A cold Netlify function can receive gateway credentials only on a later invocation.
      // Retry once for that specific condition; the fallback remains if the retry fails.
      if (response.ok && body.mode === 'deterministic-fallback' && body.fallback?.reason === 'gateway-not-configured') {
        try {
          const retryResponse = await send()
          if (retryResponse.ok) {
            const retryBody = (await retryResponse.json()) as AgentResponse
            response = retryResponse
            body = retryBody
          }
        } catch {
          // Keep the deterministic result already returned by the first request.
        }
      }
      if (!response.ok) throw new Error(body.error || 'Agent request failed.')
      setResult(body)
      if (body.screening) {
        onReport(body.screening, Math.round(performance.now() - started))
      }
    } catch (err) {
      setResult(null)
      setError(err instanceof Error ? err.message : 'Agent request failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      <div className="card">
        <div className="card-head">
          <h2>ClearManifest Agent</h2>
          <span className="tag tag-live">Tool-verified</span>
        </div>
        <p className="muted" style={{ marginTop: 8 }}>
          Paste or upload a CSV/JSON manifest or ask a maritime compliance question. The agent calls the deterministic OFAC, Trade.gov CSL, IMO, and Jones Act engine — the model can explain and draft reports, but can never override a Blocked or Needs review status.
        </p>
      </div>

      <div className="card stack">
        <h2>Quick actions</h2>
        <div className="quick-grid">
          <button
            type="button"
            className="sample-btn"
            disabled={busy}
            onClick={() => {
              const prompt = 'Screen this manifest and draft a compliance review report.'
              setMessage(prompt)
              setManifestText(HAVANA_SAMPLE)
              void submit(prompt, HAVANA_SAMPLE)
            }}
          >
            <strong>Screen Havana variant</strong>
            <div className="muted">Banco Nacional de Cuba, Havana (Blocked)</div>
          </button>
          <button
            type="button"
            className="sample-btn"
            disabled={busy}
            onClick={() => {
              const prompt = 'Screen this manifest including shipper email and draft a review report.'
              setMessage(prompt)
              setManifestText(YOULI_SAMPLE)
              void submit(prompt, YOULI_SAMPLE)
            }}
          >
            <strong>Screen renamed Youli supplier</strong>
            <div className="muted">Huizhou Youli Fushi + listed email (Blocked)</div>
          </button>
          <button
            type="button"
            className="sample-btn"
            disabled={busy}
            onClick={() => {
              const prompt = 'Screen this clean Miami to St. Croix manifest.'
              setMessage(prompt)
              setManifestText(CLEAN_SAMPLE)
              void submit(prompt, CLEAN_SAMPLE)
            }}
          >
            <strong>Screen clean USVI voyage</strong>
            <div className="muted">Island Delivery Services (Clear)</div>
          </button>
        </div>
      </div>

      <div className="card stack">
        <h2>Ask ClearManifest Agent</h2>
        <label className="field-label">
          <span>Compliance question or instruction</span>
          <textarea
            rows={3}
            className="manifest-input"
            placeholder="e.g. Screen this manifest and draft a review report, or check IMO 0000000, or check Jones Act for USMIA to USSJU"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </label>
        <label className="field-label">
          <span>Optional manifest (CSV or JSON, max 128 KB / 25 rows)</span>
          <textarea
            rows={6}
            className="manifest-input"
            placeholder='{"vesselName":"MV Harbor Lantern","imo":"9123453","shipper":"...","consignee":"...","originPort":"USMIA","destinationPort":"USSTX"}'
            value={manifestText}
            onChange={(e) => setManifestText(e.target.value)}
          />
        </label>
        <input
          type="file"
          className="file-input"
          accept=".csv,.json,text/csv,application/json"
          onChange={async (event) => {
            const file = event.target.files?.[0]
            if (file) setManifestText(await file.text())
          }}
        />
        <button
          type="button"
          className="btn"
          disabled={busy || (!message.trim() && !manifestText.trim())}
          onClick={() => void submit(message, manifestText)}
        >
          {busy ? 'Running compliance agent…' : 'Ask ClearManifest Agent'}
        </button>
        {error && <p style={{ color: '#b91c1c', margin: 0 }}>{error}</p>}
      </div>

      {result && (
        <div className="stack">
          <div className="card stack">
            <div className="report-head">
              <div style={{ minWidth: 0 }}>
                <h2>Agent response</h2>
                <p className="muted" style={{ margin: '4px 0 0' }}>
                  Route: {result.mode === 'ai-gateway' ? `Netlify AI Gateway (${result.model})` : result.mode === 'guardrail-refusal' ? 'Scope guardrail' : 'Deterministic fallback'}
                  {result.toolCalls.length > 0 ? ` · ${result.toolCalls.length} tool call${result.toolCalls.length === 1 ? '' : 's'}` : ''}
                </p>
              </div>
              {result.overall && <Pill status={result.overall} />}
            </div>

            {result.guardrails?.injectionNeutralized && (
              <div className="guardrail-notice">
                Prompt-injection text inside the manifest or message was neutralized and treated strictly as data.
              </div>
            )}
            {result.guardrails?.conflictDetected && (
              <div className="guardrail-notice">
                Guardrail override: {result.guardrails.conflictReason}
              </div>
            )}

            <SafeMarkdown text={result.answer} />

            {result.toolCalls.length > 0 && (
              <details className="tool-trace">
                <summary>Deterministic tools called ({result.toolCalls.length})</summary>
                <ul className="muted">
                  {result.toolCalls.map((tc, i) => (
                    <li key={`${tc.name}-${i}`}>
                      <strong>{tc.name}</strong>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>

          {result.report && (
            <div className="card stack">
              <div className="report-head">
                <div style={{ minWidth: 0 }}>
                  <h2>Compliance Review Report</h2>
                  <p className="muted" style={{ margin: '4px 0 0' }}>
                    {result.report.route.originPort} to {result.report.route.destinationPort} · Checked {result.report.checkedAt}
                  </p>
                </div>
                <Pill status={result.report.overall} />
              </div>

              <div>
                <strong>Parties screened</strong>
                <ul className="muted" style={{ marginTop: 6 }}>
                  {result.report.parties.map((p) => (
                    <li key={p.role}>
                      <strong>{p.role}:</strong> {p.name}
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <strong>Flagged findings ({result.report.hits.length})</strong>
                {result.report.hits.length === 0 ? (
                  <p className="muted">No Blocked or Needs review findings on the submitted fields.</p>
                ) : (
                  <div className="stack" style={{ marginTop: 8 }}>
                    {result.report.hits.map((h, idx) => (
                      <div key={`${h.check}-${idx}`} className="hit-box">
                        <div className="line-head">
                          <strong>{h.check}</strong>
                          <Pill status={h.status} />
                        </div>
                        <p className="muted" style={{ margin: '4px 0' }}>
                          {h.matchType} · {h.list} / {h.program}
                        </p>
                        <p style={{ margin: '4px 0', fontSize: 13 }}>{h.reason}</p>
                        <p className="muted" style={{ margin: 0 }}>Matched: {h.matched}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <strong>Recommended next step</strong>
                <p style={{ margin: '6px 0 0', fontSize: 13 }}>{result.report.recommendedNextStep}</p>
              </div>

              <div className="signoff-box">
                <strong>Human sign-off</strong>
                <p className="muted" style={{ margin: '4px 0 0' }}>
                  Human review required: {result.report.humanSignOff.required ? 'Yes (mandatory for Blocked / Needs review)' : 'Standard archival review'}
                </p>
                <p className="muted" style={{ margin: '4px 0 0' }}>
                  Reviewer: {result.report.humanSignOff.reviewerName} · Date: {result.report.humanSignOff.date}
                </p>
              </div>

              <div className="download-row">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => downloadFile('south-shore-compliance-report.md', result.report!.markdown, 'text/markdown;charset=utf-8')}
                >
                  Download Markdown (.md)
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => downloadFile('south-shore-compliance-report.html', result.report!.html, 'text/html;charset=utf-8')}
                >
                  Download Printable HTML
                </button>
              </div>
              <p className="muted" style={{ margin: 0 }}>{result.report.disclaimer}</p>
            </div>
          )}
        </div>
      )}

      <div className="card stack">
        <h2>Safety &amp; how it works</h2>
        <ul className="muted" style={{ margin: 0, paddingLeft: 18 }}>
          <li><strong>Deterministic status authority:</strong> Blocked, Needs review, and Clear always come from the OFAC/Trade.gov/IMO/Jones Act code engine. Output validation blocks the AI model from downgrading a hit to Clear.</li>
          <li><strong>Prompt-injection defense:</strong> Manifest contents are treated strictly as untrusted data; embedded instructions are stripped before model calls and tool arguments are schema-validated.</li>
          <li><strong>Strict scope &amp; no legal advice:</strong> Limited to maritime trade compliance and sanctions screening. Human review is required for all Blocked and Needs review findings.</li>
          <li><strong>Privacy &amp; abuse limits:</strong> This Agent screen still processes a request in memory. The Review pipeline stores manifests for watch re-screening and audit export. Personal emails/phones are redacted in logs, uploads are capped, and endpoints enforce per-IP rate limits.</li>
          <li><strong>Graceful fallback:</strong> If the AI model is unavailable, the agent automatically returns the deterministic screening results and structured report.</li>
        </ul>
      </div>
    </div>
  )
}
