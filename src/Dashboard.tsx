import { useEffect, useMemo, useState } from 'react'
import ScreenPanel from './ScreenPanel'
import VesselMap from './VesselMap'
import type { ListSourceInfo, ReviewStatus, ScreeningReport } from '../lib/types'

type TabId = 'dashboard' | 'manifests' | 'vessels' | 'analytics' | 'settings'

const TABS: { id: TabId; label: string; icon: string }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: '⌂' },
  { id: 'manifests', label: 'Manifests', icon: '▤' },
  { id: 'vessels', label: 'Vessels', icon: '⛴' },
  { id: 'analytics', label: 'Analytics', icon: '◔' },
  { id: 'settings', label: 'Settings', icon: '⚙' },
]

const SAMPLE_LINES = [
  { time: '14:05', vessel: 'MV Harbor Lantern', port: 'USSTX', status: 'Clear' as ReviewStatus, check: 'Jones Act coastwise check' },
  { time: '14:06', vessel: 'MV Harbor Lantern', port: 'USSTX', status: 'Needs review' as ReviewStatus, check: 'Party name screen' },
  { time: '14:07', vessel: 'MV Harbor Lantern', port: 'USSTX', status: 'Blocked' as ReviewStatus, check: 'Sanctions list screen' },
  { time: '14:08', vessel: 'MV Harbor Lantern', port: 'USSTX', status: 'Needs review' as ReviewStatus, check: 'Manifest completeness check' },
]

const VESSELS = [
  { name: 'MV Harbor Lantern', flag: 'Panama', route: 'USMIA to USSTX', note: 'Miami to St. Croix is outside the Jones Act under 46 U.S.C. 55101(b).' },
  { name: 'MV Sample Star', flag: 'Liberia', route: 'USJAX to USSJU', note: 'Not coastwise-qualified. Mainland to Puerto Rico needs review under 46 U.S.C. 55102.' },
  { name: 'MV Mainland Demo', flag: 'Marshall Islands', route: 'USMIA to USSAV', note: 'Not coastwise-qualified. Mainland to mainland needs review under 46 U.S.C. 55102.' },
  { name: 'MV Island Trader', flag: 'United States', route: 'USSTX local', note: 'Sample U.S.-flag vessel. Coastwise qualification still has to be confirmed for 55102 routes.' },
]

const CONTACTS = [
  { segment: 'Independent customs brokers', place: 'Christiansted and Frederiksted', role: 'Operations manager' },
  { segment: 'Small freight forwarders', place: 'St. Croix and Puerto Rico lanes', role: 'Compliance lead' },
  { segment: 'Regional feeder carriers', place: 'Caribbean island hops', role: 'Port captain' },
]

function Pill({ status }: { status: ReviewStatus | string }) {
  const cls =
    status === 'Clear' || status === 'Clear to load' || status === 'Approved'
      ? 'pill pill-clear'
      : status === 'Blocked'
        ? 'pill pill-block'
        : 'pill pill-review'
  return <span className={cls}>{status}</span>
}

function SourceTag({ live }: { live: boolean }) {
  return <span className={`tag ${live ? 'tag-live' : 'tag-sample'}`}>{live ? 'Live' : 'Sample'}</span>
}

export default function Dashboard() {
  const [tab, setTab] = useState<TabId>('dashboard')
  const [lists, setLists] = useState<ListSourceInfo[]>([])
  const [listsLoading, setListsLoading] = useState(true)
  const [liveReport, setLiveReport] = useState<ScreeningReport | null>(null)
  const [lastMs, setLastMs] = useState<number | null>(null)
  const [offerNote, setOfferNote] = useState(false)

  useEffect(() => {
    fetch('/api/lists')
      .then(async (response) => {
        const body = await response.json()
        if (response.ok) setLists(body.sources ?? [])
      })
      .finally(() => setListsLoading(false))
  }, [])

  const live = Boolean(liveReport)
  const lines = liveReport
    ? liveReport.lines.map((line) => ({
        time: line.checkedAt.slice(11, 16),
        vessel: liveReport.manifest.vesselName,
        port: liveReport.manifest.destinationPort,
        status: line.status,
        check: line.check,
      }))
    : SAMPLE_LINES

  const counts = useMemo(() => {
    const clear = lines.filter((line) => line.status === 'Clear').length
    const review = lines.filter((line) => line.status === 'Needs review').length
    const blocked = lines.filter((line) => line.status === 'Blocked').length
    const jones = lines.filter((line) => line.check.toLowerCase().includes('jones') && line.status !== 'Clear').length
    const ofac = lines.filter((line) => line.status === 'Blocked').length
    const clearRate = lines.length ? Math.round((clear / lines.length) * 100) : 0
    return { clear, review, blocked, jones, ofac, clearRate, total: lines.length }
  }, [lines])

  const featured = liveReport?.manifest.vesselName ?? 'MV Harbor Lantern'
  const featuredRoute = liveReport
    ? `${liveReport.manifest.originPort} to ${liveReport.manifest.destinationPort}`
    : 'USMIA to USSTX'
  const featuredStatus = liveReport?.overall ?? 'Blocked'

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="logo-mark">SF</div>
          <div className="brand-text">
            <strong>South Shore</strong>
            <span>FINTECH</span>
          </div>
        </div>
        <nav className="desktop-nav">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-btn ${tab === item.id ? 'active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div className="top-actions">
          <div className="icon-btn" aria-hidden="true">🔔</div>
          <div className="avatar phone-only" aria-hidden="true">☰</div>
          <div className="avatar desktop-only" aria-hidden="true">SS</div>
        </div>
      </header>

      <div className="demo-strip">
        DEMO DATA for sample widgets. Live screening uses official OFAC and Trade.gov lists. Prospect rows are target segments, not signed customers.
      </div>

      <main className="page">
        {tab === 'dashboard' && (
          <>
            <div className="page-head">
              <h1>Maritime Compliance Dashboard</h1>
              <SourceTag live={live} />
            </div>

            {listsLoading && (
              <div className="card loading-card" style={{ marginBottom: 14 }}>
                <h2>Loading official lists</h2>
                <div className="skeleton" />
                <div className="skeleton" style={{ width: '70%' }} />
                <p className="muted">Pre-warming OFAC and Trade.gov files. First load can take about 10 seconds.</p>
              </div>
            )}

            <section className="phone-dash stack">
              <div className="phone-pills">
                <div className="phone-pill"><span>Active Vessels</span><b>{VESSELS.length}</b></div>
                <div className="phone-pill"><span>Vetting Queue</span><b>{counts.review}</b></div>
                <div className="phone-pill"><span>Alerts</span><b>{counts.blocked}</b></div>
              </div>
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <strong>{featured}</strong>
                  <SourceTag live={live} />
                </div>
                <p className="muted">{featuredRoute}</p>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
                  <Pill status={featuredStatus} />
                  <span className="muted">Flags {counts.blocked + counts.review}</span>
                </div>
              </div>
              <div className="card">
                <h2>Latest Manifest</h2>
                <p style={{ margin: '8px 0' }}><strong>{live ? 'LIVE-SESSION' : 'SAMPLE-MNF-001'}</strong></p>
                <Pill status={featuredStatus} />
              </div>
            </section>

            <section className="dash-grid desktop-only">
              <div className="stack">
                <div className="card">
                  <h2>System Status</h2>
                  <p className="status-word"><span className="dot" />{listsLoading ? 'LOADING' : lists.every((item) => item.ok) ? 'LISTS READY' : 'LIST ISSUE'}</p>
                  <p className="muted">
                    {listsLoading
                      ? 'Downloading official screening files.'
                      : `${lists.filter((item) => item.ok).length} official lists loaded`}
                  </p>
                </div>
                <div className="card">
                  <h2>Vessel Tracker</h2>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
                    <strong>{featured}</strong>
                    <Pill status={featuredStatus} />
                  </div>
                  <p className="muted">{featuredRoute} · sample route to St. Croix</p>
                  <VesselMap />
                </div>
                <div className="card">
                  <h2>Regional Alerts</h2>
                  <p className="alert-number">{counts.blocked} Blocked</p>
                  <p className="muted">{counts.review} need review in the current {live ? 'live' : 'sample'} set.</p>
                </div>
              </div>

              <div className="stack">
                <div className="card">
                  <h2>Recent Activity Log</h2>
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Timestamp</th>
                        <th>Vessel</th>
                        <th>Port</th>
                        <th>Status</th>
                        <th>Check</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lines.map((line) => (
                        <tr key={`${line.time}-${line.check}`}>
                          <td>{line.time}</td>
                          <td>{line.vessel}</td>
                          <td>{line.port}</td>
                          <td><Pill status={line.status} /></td>
                          <td>{line.check}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="card">
                  <h2>Sample Manifest</h2>
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Vessel</th>
                        <th>Route</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>{featured}</td>
                        <td>{featuredRoute}</td>
                        <td><Pill status={featuredStatus} /></td>
                      </tr>
                    </tbody>
                  </table>
                  <p className="muted" style={{ marginTop: 10 }}>
                    USVI Statutory Exemption: Miami to St. Croix is not a Jones Act movement under 46 U.S.C. 55101(b).
                  </p>
                </div>
              </div>

              <div className="stack col-right">
                <div className="card">
                  <h2>Compliance Metrics</h2>
                  <div className="metric-row">
                    <div className="metric"><span className="muted">Jones Act</span><strong>{counts.jones}</strong><div className="bar"><span style={{ width: `${Math.min(100, counts.jones * 25)}%` }} /></div></div>
                    <div className="metric"><span className="muted">OFAC</span><strong>{counts.ofac}</strong><div className="bar"><span style={{ width: `${Math.min(100, counts.ofac * 25)}%` }} /></div></div>
                    <div className="metric"><span className="muted">Clear</span><strong>{counts.clearRate}%</strong><div className="bar"><span style={{ width: `${counts.clearRate}%` }} /></div></div>
                  </div>
                </div>
                <div className="card">
                  <h2>Vetting Statistics</h2>
                  <div className="stat-row">
                    <div className="stat"><span className="muted">Checks</span><strong>{counts.total}</strong></div>
                    <div className="stat"><span className="muted">Flags</span><strong>{counts.review + counts.blocked}</strong></div>
                    <div className="stat"><span className="muted">Last screen</span><strong>{lastMs == null ? '—' : `${lastMs}ms`}</strong></div>
                  </div>
                </div>
                <div className="card">
                  <h2>Vessel Compliance Status</h2>
                  <div className="chart-wrap">
                    <svg className="area-chart" viewBox="0 0 300 120" aria-hidden="true">
                      <path d="M0 90 C 40 70, 70 80, 100 60 C 140 35, 170 55, 210 40 C 240 30, 270 45, 300 28 L 300 120 L 0 120 Z" fill="#bbf7d0" />
                      <path d="M0 90 C 40 70, 70 80, 100 60 C 140 35, 170 55, 210 40 C 240 30, 270 45, 300 28" fill="none" stroke="#16a34a" strokeWidth="3" />
                    </svg>
                    <svg className="area-chart" viewBox="0 0 120 120" style={{ position: 'absolute', inset: 0, margin: 'auto', width: 92, height: 92 }}>
                      <circle cx="60" cy="60" r="42" fill="white" stroke="#e5edf5" strokeWidth="10" />
                      <circle
                        cx="60"
                        cy="60"
                        r="42"
                        fill="none"
                        stroke="#16a34a"
                        strokeWidth="10"
                        strokeDasharray={`${(counts.clearRate / 100) * 264} 264`}
                        transform="rotate(-90 60 60)"
                      />
                    </svg>
                    <div className="donut-center">
                      <div>
                        <strong>{counts.clearRate}%</strong>
                        <span>CLEAR</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        {tab === 'manifests' && (
          <>
            <div className="page-head">
              <h1>Manifests</h1>
              <SourceTag live={live} />
            </div>
            <ScreenPanel
              lists={lists}
              listsLoading={listsLoading}
              onReport={(report, elapsedMs) => {
                setLiveReport(report)
                setLastMs(elapsedMs)
                setLists(report.lists)
              }}
            />
          </>
        )}

        {tab === 'vessels' && (
          <>
            <div className="page-head">
              <h1>Vessels</h1>
              <span className="tag tag-sample">Sample</span>
            </div>
            <div className="stack">
              {VESSELS.map((vessel) => (
                <div key={vessel.name} className="card">
                  <strong>{vessel.name}</strong>
                  <p className="muted">Flag: {vessel.flag} · {vessel.route}</p>
                  <p className="muted">{vessel.note}</p>
                </div>
              ))}
            </div>
          </>
        )}

        {tab === 'analytics' && (
          <>
            <div className="page-head">
              <h1>Analytics</h1>
              <SourceTag live={live} />
            </div>
            <div className="stack">
              <div className="card">
                <h2>Session mix</h2>
                <div className="stat-row">
                  <div className="stat"><span className="muted">Clear</span><strong>{counts.clear}</strong></div>
                  <div className="stat"><span className="muted">Review</span><strong>{counts.review}</strong></div>
                  <div className="stat"><span className="muted">Blocked</span><strong>{counts.blocked}</strong></div>
                </div>
              </div>
              <div className="card">
                <h2>Clear rate</h2>
                <p className="status-word">{counts.clearRate}%</p>
                <div className="bar"><span style={{ width: `${counts.clearRate}%` }} /></div>
              </div>
            </div>
          </>
        )}

        {tab === 'settings' && (
          <>
            <div className="page-head">
              <h1>Settings</h1>
            </div>
            <div className="card">
              <h2>List sources</h2>
              {listsLoading && <p className="muted">Loading official list dates…</p>}
              <ul className="muted">
                {lists.map((source) => (
                  <li key={source.id}>{source.name} — as of {source.asOf || 'unavailable'}</li>
                ))}
              </ul>
              <p className="muted">This is screening support, not customs clearance or legal advice.</p>
            </div>
          </>
        )}

        <div className="footer-block">
          <div className="card">
            <h2>First paid offer</h2>
            <p><strong>10-manifest prepaid review — $500</strong></p>
            <p className="muted">For independent customs brokers and small freight forwarders. A person reviews 10 redacted past manifests.</p>
            <button className="btn" type="button" onClick={() => setOfferNote(true)}>Request the 10-manifest review</button>
            {offerNote && <p className="muted">This demo does not take payment or submit a form.</p>}
          </div>
          <div className="card">
            <h2>Contacts</h2>
            <p><strong>South Shore FinTech</strong></p>
            <p className="muted">St. Croix, U.S. Virgin Islands. Christiansted operations desk.</p>
            <p className="muted">Prospect rows are target segments, not signed customers.</p>
            {CONTACTS.map((row) => (
              <p key={row.segment} className="muted">{row.segment} · {row.place} · {row.role}</p>
            ))}
          </div>
          <p className="muted">This is screening support, not customs clearance or legal advice.</p>
        </div>
      </main>

      <nav className="bottom-nav">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={tab === item.id ? 'active' : ''}
            onClick={() => setTab(item.id)}
          >
            <span>{item.icon}</span>
            {item.label}
          </button>
        ))}
      </nav>
    </div>
  )
}
