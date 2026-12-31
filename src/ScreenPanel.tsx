import { useEffect, useState } from 'react'
import { SAMPLE_MANIFESTS } from '../lib/samples.js'
import type { ListSourceInfo, ReviewStatus, ScreeningReport } from '../lib/types'

function StatusPill({ status }: { status: ReviewStatus | string }) {
  const tone =
    status === 'Clear'
      ? 'bg-emerald-50 text-emerald-700'
      : status === 'Blocked'
        ? 'bg-red-50 text-red-600'
        : 'bg-amber-50 text-amber-700'
  return (
    <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap ${tone}`}>
      {status}
    </span>
  )
}

export default function ScreenPanel() {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [report, setReport] = useState<ScreeningReport | null>(null)
  const [lists, setLists] = useState<ListSourceInfo[]>([])

  useEffect(() => {
    fetch('/api/lists')
      .then(async (response) => {
        const body = await response.json()
        if (response.ok) setLists(body.sources ?? [])
      })
      .catch(() => {
        setLists([])
      })
  }, [])

  const runScreen = async (payload: string) => {
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/screen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: payload }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Screening failed.')
      setReport(body as ScreeningReport)
      setLists((body as ScreeningReport).lists ?? [])
    } catch (err) {
      setReport(null)
      setError(err instanceof Error ? err.message : 'Screening failed.')
    } finally {
      setBusy(false)
    }
  }

  const onFile = async (file: File | undefined) => {
    if (!file) return
    const contents = await file.text()
    setText(contents)
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="text-[11px] font-bold tracking-widest text-amber-700 uppercase">
          Live screening
        </p>
        <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight mt-1">
          Screen a manifest
        </h1>
        <p className="text-sm text-slate-500 mt-2 leading-relaxed">
          Paste or upload a small CSV or JSON manifest. Checks run against official OFAC and
          Trade.gov lists. This is screening support, not customs clearance or legal advice.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
        <p className="text-[11px] font-bold tracking-widest text-slate-400 uppercase">
          One-click samples
        </p>
        <div className="grid grid-cols-1 gap-2">
          {SAMPLE_MANIFESTS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              disabled={busy}
              onClick={() => {
                const payload = JSON.stringify(sample.manifest, null, 2)
                setText(payload)
                void runScreen(payload)
              }}
              className="text-left rounded-xl border border-slate-200 px-3 py-3 hover:bg-slate-50"
            >
              <p className="text-sm font-bold text-slate-900">{sample.label}</p>
              <p className="text-xs text-slate-500 mt-1">{sample.summary}</p>
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
        <label className="block text-[11px] font-bold tracking-widest text-slate-400 uppercase">
          Manifest CSV or JSON
        </label>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={10}
          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-mono"
          placeholder='{"vesselName":"MV Harbor Lantern","imo":"9345678","shipper":"Sample Tide Exports","consignee":"Northstar Sample Trading","notifyParty":"Christiansted Sample Brokers","originPort":"USMIA","destinationPort":"USSTX"}'
        />
        <input
          type="file"
          accept=".csv,.json,text/csv,application/json"
          onChange={(event) => void onFile(event.target.files?.[0])}
          className="block w-full text-xs text-slate-500"
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => void runScreen(text)}
          className="w-full bg-slate-900 text-white font-bold py-3 rounded-lg disabled:opacity-60"
        >
          {busy ? 'Screening…' : 'Run screening'}
        </button>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </div>

      {lists.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
          <p className="text-[11px] font-bold tracking-widest text-slate-400 uppercase mb-2">
            Lists loaded
          </p>
          <ul className="space-y-2 text-xs text-slate-600">
            {lists.map((source) => (
              <li key={source.id}>
                <span className="font-bold text-slate-800">{source.name}</span>
                {source.ok
                  ? ` — ${source.recordCount.toLocaleString()} names, as of ${source.asOf}`
                  : ` — failed: ${source.error}`}
              </li>
            ))}
          </ul>
        </div>
      )}

      {report && (
        <section className="space-y-3">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold tracking-widest text-slate-400 uppercase">
                  Screening report
                </p>
                <p className="text-lg font-extrabold text-slate-900 mt-1">
                  {report.manifest.vesselName}
                </p>
              </div>
              <StatusPill status={report.overall} />
            </div>
            <p className="text-xs text-slate-500 mt-3">
              {report.manifest.originPort} to {report.manifest.destinationPort} · checked at{' '}
              {report.checkedAt}
            </p>
          </div>
          {report.lines.map((line) => (
            <article
              key={`${line.check}-${line.flag}`}
              className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-2"
            >
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-sm font-bold text-slate-900">{line.check}</h2>
                <StatusPill status={line.status} />
              </div>
              <p className="text-xs text-slate-500">
                <span className="font-bold text-slate-600">Flag: </span>
                {line.flag}
              </p>
              <p className="text-sm text-slate-600 leading-relaxed">{line.why}</p>
              <p className="text-xs text-slate-500 leading-relaxed">
                <span className="font-bold text-slate-600">Matched: </span>
                {line.matched}
              </p>
              <p className="text-xs text-slate-500 leading-relaxed">
                <span className="font-bold text-slate-600">Reviewer note: </span>
                {line.note}
              </p>
              <p className="text-[11px] font-mono text-slate-400">Checked at {line.checkedAt}</p>
            </article>
          ))}
        </section>
      )}

      <p className="text-xs text-slate-500 leading-relaxed px-1">
        This is screening support, not customs clearance or legal advice.
      </p>
    </div>
  )
}
