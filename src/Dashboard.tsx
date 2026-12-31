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
  { time: '08/12', month: 'Aug', vessel: 'MV Harbor Lantern', port: 'USSTX', status: 'Clear' as ReviewStatus, check: 'Sample manifest' },
  { time: '08/28', month: 'Aug', vessel: 'MV Sample Star', port: 'USSTX', status: 'Clear' as ReviewStatus, check: 'Sample manifest' },
  { time: '09/09', month: 'Sep', vessel: 'MV Island Trader', port: 'USSTX', status: 'Clear' as ReviewStatus, check: 'Sample manifest' },
  { time: '09/21', month: 'Sep', vessel: 'MV Harbor Lantern', port: 'USSTX', status: 'Clear' as ReviewStatus, check: 'Sample manifest' },
  { time: '10/04', month: 'Oct', vessel: 'MV Sample Star', port: 'USSJU', status: 'Needs review' as ReviewStatus, check: 'Jones Act 55102' },
  { time: '10/18', month: 'Oct', vessel: 'MV Island Trader', port: 'USSTX', status: 'Clear' as ReviewStatus, check: 'Sample manifest' },
  { time: '11/02', month: 'Nov', vessel: 'MV Harbor Lantern', port: 'USSTX', status: 'Clear' as ReviewStatus, check: 'Sample manifest' },
  { time: '11/19', month: 'Nov', vessel: 'MV Mainland Demo', port: 'USSTX', status: 'Clear' as ReviewStatus, check: 'Sample manifest' },
  { time: '12/06', month: 'Dec', vessel: 'MV Sample Star', port: 'USSTX', status: 'Clear' as ReviewStatus, check: 'Sample manifest' },
  { time: '12/14', month: 'Dec', vessel: 'MV Test Mariner', port: 'USSTX', status: 'Blocked' as ReviewStatus, check: 'Sample sanctions flag' },
  { time: '12/22', month: 'Dec', vessel: 'MV Harbor Lantern', port: 'USSTX', status: 'Clear' as ReviewStatus, check: 'Sample manifest' },
  { time: '12/30', month: 'Dec', vessel: 'MV Island Trader', port: 'USSTX', status: 'Clear' as ReviewStatus, check: 'Sample manifest' },
]

const MONTHS = ['Aug', 'Sep', 'Oct', 'Nov', 'Dec']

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
    status === 'Clear' || status === 'CLEAR' || status === 'CLEAR_TO_LOAD' || status === 'Clear to load' || status === 'Approved'
      ? 'pill pill-clear'
      : status === 'Blocked'
        ? 'pill pill-block'
        : 'pill pill-review'
  return <span className={cls}>{status}</span>
}

function NavIcon({ id }: { id: TabId }) {
  const common = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8 }
  if (id === 'dashboard') return <svg {...common}><path d="M4 11 L12 4 L20 11 V20 H4 Z" /></svg>
  if (id === 'manifests') return <svg {...common}><circle cx="9" cy="8" r="3" /><circle cx="16" cy="9" r="2.4" /><path d="M3.5 19 C4 15, 7 14, 9 14 C11 14, 14 15, 14.5 19" /><path d="M14 19 C14.4 16.5, 16 15.5, 17.5 15.5 C19 15.5, 20.6 16.6, 21 19" /></svg>
  if (id === 'vessels') return <svg {...common}><path d="M12 5 V19 M5 12 H19" /></svg>
  if (id === 'analytics') return <svg {...common}><path d="M6 9 A6 6 0 0 1 18 9 C18 14 20 15 20 15 H4 C4 15 6 14 6 9" /><path d="M10 18 A2 2 0 0 0 14 18" /></svg>
  return <svg {...common}><circle cx="12" cy="12" r="3" /><path d="M12 3 V6 M12 18 V21 M3 12 H6 M18 12 H21 M5.6 5.6 L7.7 7.7 M16.3 16.3 L18.4 18.4 M18.4 5.6 L16.3 7.7 M7.7 16.3 L5.6 18.4" /></svg>
}

function PillIcon({ kind }: { kind: 'vessels' | 'queue' | 'alerts' }) {
  const common = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8 }
  if (kind === 'vessels') {
    return (
      <svg {...common} aria-hidden="true">
        <path d="M4 15 L6 10 H18 L20 15 Z" />
        <path d="M8 10 V7 H13 V10" />
        <path d="M3 18 C6 16.5, 9 19.5, 12 18 C15 16.5, 18 19.5, 21 18" />
        <rect x="15.2" y="4.2" width="4.2" height="3.4" rx="0.6" />
        <path d="M16.2 4.2 V3.4 A1.1 1.1 0 0 1 18.4 3.4 V4.2" />
      </svg>
    )
  }
  if (kind === 'queue') {
    return (
      <svg {...common} aria-hidden="true">
        <circle cx="12" cy="13" r="6.2" />
        <path d="M12 10.2 V13 L14.2 14.4" />
        <path d="M16.8 6.2 A7.4 7.4 0 0 1 19.2 9.4" />
        <path d="M19.4 6.4 V9.6 H16.2" />
      </svg>
    )
  }
  return (
    <svg {...common} aria-hidden="true">
      <path d="M12 4 L21 19 H3 Z" />
      <path d="M12 10 V14" />
      <path d="M12 16.4 V16.6" />
    </svg>
  )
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
        month: 'Live',
        vessel: liveReport.manifest.vesselName,
        port: liveReport.manifest.destinationPort,
        status: line.status,
        check: line.check,
      }))
    : SAMPLE_LINES
  const activity = liveReport ? lines : lines.slice(-8)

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
  const featuredStatus = liveReport?.overall ?? 'Clear'
  const riskScore = featuredStatus === 'Clear' ? 0 : featuredStatus === 'Needs review' ? 42 : 91
  const latestManifest = live ? 'LIVE-SESSION' : 'SAMPLE-MNF-012'
  const latestStatus = featuredStatus === 'Clear' ? 'Approved' : featuredStatus
  const trackerStatus = featuredStatus === 'Clear' ? 'CLEAR_TO_LOAD' : featuredStatus
  const sampleLastCheck = SAMPLE_LINES[SAMPLE_LINES.length - 1]?.time ?? '12/30'
  const lastScreen = liveReport
    ? `${liveReport.checkedAt.slice(11, 16)}${lastMs == null ? '' : ` · ${lastMs}ms`}`
    : `${sampleLastCheck} SAMPLE`
  const listDate = lists.find((item) => item.ok)?.asOf?.slice(0, 10) || 'pending'
  const monthSeries = MONTHS.map((month) => {
    const rows = SAMPLE_LINES.filter((line) => line.month === month)
    const clear = rows.filter((line) => line.status === 'Clear').length
    return rows.length ? Math.round((clear / rows.length) * 100) : 0
  })
  const chartPath = monthSeries
    .map((value, index) => {
      const x = 16 + index * 66
      const y = 100 - value * 0.7
      return `${index === 0 ? 'M' : 'L'} ${x} ${y}`
    })
    .join(' ')

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <svg className="logo-mark" viewBox="0 0 40 40" aria-hidden="true">
            <path d="M20 3 L34 9 V20 C34 29 28 35 20 38 C12 35 6 29 6 20 V9 Z" fill="#123056" stroke="#d4a017" strokeWidth="1.6" />
            <path d="M10 22 C14 18, 18 24, 22 20 C26 16, 30 22, 32 19" fill="none" stroke="#2dd4bf" strokeWidth="2" />
            <path d="M11 27 C15 23, 19 29, 23 25 C27 21, 30 26, 32 24" fill="none" stroke="#7dd3fc" strokeWidth="1.6" />
          </svg>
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
        Demo · sample data + live official lists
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
                <div className="phone-pill"><PillIcon kind="vessels" /><span>Active Vessels</span><b>{VESSELS.length}</b></div>
                <div className="phone-pill"><PillIcon kind="queue" /><span>Vetting Queue</span><b>{counts.review}</b></div>
                <div className="phone-pill"><PillIcon kind="alerts" /><span>Alerts</span><b>{counts.blocked}</b></div>
              </div>
              <div className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <strong>{featured}</strong>
                  <SourceTag live={live} />
                </div>
                <p className="muted">{featuredRoute}</p>
                <div className="vessel-meta">
                  <div>
                    <span className="muted">Status</span>
                    <div><Pill status={featuredStatus === 'Clear' ? 'CLEAR' : featuredStatus} /></div>
                  </div>
                  <div>
                    <span className="muted">Risk Score</span>
                    <strong>{riskScore}</strong>
                  </div>
                </div>
              </div>
              <div className="card">
                <h2>Latest Manifest</h2>
                <p style={{ margin: '8px 0' }}><strong>{latestManifest}</strong></p>
                <Pill status={latestStatus} />
              </div>
            </section>

            <section className="dash-grid desktop-only">
              <div className="stack">
                <div className="card">
                  <h2>System Status</h2>
                  <p className="status-word"><span className="dot" />{listsLoading ? 'LOADING' : lists.every((item) => item.ok) ? 'ACTIVE' : 'LIST ISSUE'}</p>
                  <p className="muted">
                    {listsLoading
                      ? 'Downloading official screening files.'
                      : `${lists.filter((item) => item.ok).length} official lists loaded · as of ${listDate}`}
                  </p>
                </div>
                <div className="card">
                  <h2>Vessel Tracker</h2>
                  <div className="vessel-strip">
                    <div>
                      <strong>{featured}</strong>
                      <div className="vessel-strip-top">
                        <span>{featuredRoute}</span>
                        <Pill status={trackerStatus} />
                      </div>
                    </div>
                    <div className="vessel-strip-meta">
                      <div>
                        <span>Risk {riskScore.toFixed(1)}</span>
                        {!live && <span className="tag tag-sample">Sample</span>}
                      </div>
                      <div>
                        <span>ETA 14:30</span>
                        <span className="tag tag-sample">Sample</span>
                      </div>
                    </div>
                  </div>
                  <VesselMap />
                </div>
                <div className="card">
                  <div className="card-head">
                    <h2>Regional Alerts</h2>
                    <button className="alert-link" type="button" onClick={() => setTab('manifests')}>
                      {counts.blocked} Critical
                    </button>
                  </div>
                  <p className="alert-number">{counts.blocked} <span>Critical</span></p>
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
                        <th>Signature</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activity.map((line) => (
                        <tr key={`${line.time}-${line.check}`}>
                          <td>{line.time}</td>
                          <td>{line.vessel}</td>
                          <td>{line.port}</td>
                          <td><Pill status={line.status} /></td>
                          <td className="sig-cell">{line.check}</td>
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
                    <div className="stat"><span className="muted">Last screen</span><strong className="compact">{lastScreen}</strong></div>
                  </div>
                </div>
                <div className="card">
                  <h2>Vessel Compliance Status <span className="tag tag-sample">Sample</span></h2>
                  <div className="chart-wrap">
                    <svg className="area-chart" viewBox="0 0 300 120" aria-hidden="true">
                      <path d={`${chartPath} L 280 110 L 16 110 Z`} fill="#bbf7d0" />
                      <path d={chartPath} fill="none" stroke="#16a34a" strokeWidth="3" />
                      {MONTHS.map((month, index) => (
                        <text key={month} x={16 + index * 66} y="118" fontSize="9" fill="#6b7c90">{month}</text>
                      ))}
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
              <p className="muted">Dashboard widgets use fictional sample manifests. Live screening uses official OFAC and Trade.gov lists. Prospect rows are target segments, not signed customers.</p>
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
            <NavIcon id={item.id} />
            <span className="sr-only">{item.label}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}
