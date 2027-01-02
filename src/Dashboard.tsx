import { startAuthentication, startRegistration } from '@simplewebauthn/browser'
import { useEffect, useMemo, useRef, useState } from 'react'
import AgentPanel from './AgentPanel'
import ReviewPanel from './ReviewPanel'
import ScreenPanel from './ScreenPanel'
import VesselMap from './VesselMap'
import type { ListSourceInfo, ReviewStatus, ScreeningReport } from '../lib/types'

type TabId = 'dashboard' | 'review' | 'agent' | 'manifests' | 'vessels' | 'analytics' | 'settings'

const TABS: { id: TabId; label: string; icon: string }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: '⌂' },
  { id: 'review', label: 'Review', icon: '☰' },
  { id: 'agent', label: 'Agent', icon: '✦' },
  { id: 'manifests', label: 'Manifests', icon: '▤' },
  { id: 'vessels', label: 'Vessels', icon: '⛴' },
  { id: 'analytics', label: 'Analytics', icon: '◔' },
  { id: 'settings', label: 'Settings', icon: '⚙' },
]

const BOTTOM_TABS: TabId[] = ['dashboard', 'review', 'manifests', 'agent', 'settings']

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
      : status === 'Blocked' || status === 'BLOCKED'
        ? 'pill pill-block'
        : status === 'Not checked'
          ? 'pill pill-muted'
          : 'pill pill-review'
  return <span className={cls}>{status}</span>
}

function SourceTag({ live }: { live: boolean }) {
  return <span className={`tag ${live ? 'tag-live' : 'tag-sample'}`}>{live ? 'Live' : 'Sample'}</span>
}

function PillIcon({ kind }: { kind: 'vessels' | 'queue' | 'alerts' }) {
  const props = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true as const }
  if (kind === 'vessels') {
    return (
      <svg {...props}>
        <path d="M3 16l2 4h14l2-4H3z" />
        <path d="M6 16v-5h12v5" />
        <path d="M10 11V7h4v4" />
      </svg>
    )
  }
  if (kind === 'queue') {
    return (
      <svg {...props}>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
    )
  }
  return (
    <svg {...props}>
      <path d="M10.3 3.9L1.8 18.5A2 2 0 0 0 3.5 21.5h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </svg>
  )
}

function NavIcon({ id }: { id: TabId }) {
  const props = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  if (id === 'dashboard') return <svg {...props}><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /></svg>
  if (id === 'review') return <svg {...props}><path d="M8 6h13M8 12h13M8 18h13" /><path d="M3 6h.01M3 12h.01M3 18h.01" /></svg>
  if (id === 'agent') return <svg {...props}><path d="M12 3l2.2 5.3L20 10.5l-5.8 2.2L12 18l-2.2-5.3L4 10.5l5.8-2.2L12 3z" /></svg>
  if (id === 'manifests') return <svg {...props}><circle cx="9" cy="8" r="3" /><path d="M3 19a6 6 0 0 1 12 0" /><circle cx="17" cy="9" r="2.5" /><path d="M16 19a5 5 0 0 1 5-4" /></svg>
  if (id === 'vessels') return <svg {...props}><path d="M12 5v14M5 12h14" /></svg>
  if (id === 'analytics') return <svg {...props}><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 7h18s-3 0-3-7" /><path d="M10 19a2 2 0 0 0 4 0" /></svg>
  return <svg {...props}><circle cx="12" cy="12" r="3" /><path d="M12 3v2M12 19v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M3 12h2M19 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
}

export default function Dashboard({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [tab, setTab] = useState<TabId>('dashboard')
  const [lists, setLists] = useState<ListSourceInfo[]>([])
  const [listsLoading, setListsLoading] = useState(true)
  const [liveReport, setLiveReport] = useState<ScreeningReport | null>(null)
  const [lastMs, setLastMs] = useState<number | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [alertsOpen, setAlertsOpen] = useState(false)
  const [watchAlerts, setWatchAlerts] = useState<{ title: string; detail: string; status: ReviewStatus | string; time: string }[]>([])
  const [authed, setAuthed] = useState(false)
  const [accessCode, setAccessCode] = useState('')
  const [accessError, setAccessError] = useState('')
  const [accessBusy, setAccessBusy] = useState(false)
  const [showAccessCode, setShowAccessCode] = useState(false)
  const [passkeyNote, setPasskeyNote] = useState('')

  const menuBtnRef = useRef<HTMLButtonElement | null>(null)
  const firstMenuItemRef = useRef<HTMLButtonElement | null>(null)
  const bellBtnRef = useRef<HTMLButtonElement | null>(null)
  const alertsRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let active = true
    fetch('/api/lists')
      .then((res) => res.json())
      .then((body: { sources?: ListSourceInfo[] }) => {
        if (active && body.sources) setLists(body.sources)
      })
      .catch(() => {})
      .finally(() => {
        if (active) setListsLoading(false)
      })
    fetch('/api/session', { credentials: 'include' })
      .then((res) => {
        if (active) setAuthed(res.ok)
      })
      .catch(() => {
        if (active) setAuthed(false)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!authed) {
      setWatchAlerts([])
      return
    }
    let active = true
    fetch('/api/watch', { credentials: 'include' })
      .then((res) => res.json())
      .then((body: { alerts?: { createdAt: string; reason: string; vessel?: string; acknowledged?: boolean; overall?: string }[] }) => {
        if (!active) return
        setWatchAlerts(
          (body.alerts || [])
            .filter((alert) => !alert.acknowledged)
            .map((alert) => ({
              title: alert.vessel || 'Watch agent',
              detail: alert.reason,
              status: (alert.overall as ReviewStatus) || 'Needs review',
              time: alert.createdAt.slice(11, 16),
            })),
        )
      })
      .catch(() => {})
    return () => { active = false }
  }, [authed])

  useEffect(() => {
    if (menuOpen) {
      firstMenuItemRef.current?.focus()
    }
  }, [menuOpen])

  useEffect(() => {
    if (!menuOpen && !alertsOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (menuOpen) {
          setMenuOpen(false)
          menuBtnRef.current?.focus()
        }
        if (alertsOpen) {
          setAlertsOpen(false)
          bellBtnRef.current?.focus()
        }
      }
    }
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node
      if (alertsOpen && alertsRef.current && !alertsRef.current.contains(target) && !bellBtnRef.current?.contains(target)) {
        setAlertsOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    document.addEventListener('mousedown', onPointerDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('mousedown', onPointerDown)
    }
  }, [menuOpen, alertsOpen])

  const selectTab = (next: TabId) => {
    setTab(next)
    setMenuOpen(false)
    setAlertsOpen(false)
  }

  const gated = tab === 'review' || tab === 'vessels' || tab === 'analytics' || tab === 'settings'
  const submitAccess = async () => {
    setAccessBusy(true)
    setAccessError('')
    try {
      const response = await fetch('/api/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: accessCode }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body.error || 'Access code required.')
      setAuthed(true)
      setAccessCode('')
    } catch (error) {
      setAuthed(false)
      setAccessError(error instanceof Error ? error.message : 'Access code required.')
    } finally {
      setAccessBusy(false)
    }
  }
  const signOut = async () => {
    await fetch('/api/logout', { method: 'POST', credentials: 'include' }).catch(() => {})
    setAuthed(false)
    setShowAccessCode(false)
    setAccessCode('')
    setAccessError('')
    setTab('dashboard')
  }
  const signInWithFaceId = async () => {
    setAccessBusy(true)
    setAccessError('')
    try {
      const optionsRes = await fetch('/api/auth/login-options', { credentials: 'include' })
      const options = await optionsRes.json().catch(() => ({}))
      if (!optionsRes.ok) throw new Error(options.error || 'No passkey is registered yet.')
      const credential = await startAuthentication({ optionsJSON: options })
      const verifyRes = await fetch('/api/auth/login-verify', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential }),
      })
      const body = await verifyRes.json().catch(() => ({}))
      if (!verifyRes.ok) throw new Error(body.error || 'Face ID sign-in failed.')
      setAuthed(true)
    } catch (error) {
      setAuthed(false)
      setAccessError(error instanceof Error ? error.message : 'Face ID sign-in failed.')
    } finally {
      setAccessBusy(false)
    }
  }
  const registerPasskey = async () => {
    setPasskeyNote('')
    setAccessError('')
    try {
      const optionsRes = await fetch('/api/auth/register-options', { method: 'POST', credentials: 'include' })
      const options = await optionsRes.json().catch(() => ({}))
      if (!optionsRes.ok) throw new Error(options.error || 'Passkey enrollment is closed.')
      const credential = await startRegistration({ optionsJSON: options })
      const verifyRes = await fetch('/api/auth/register-verify', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential }),
      })
      const body = await verifyRes.json().catch(() => ({}))
      if (!verifyRes.ok) throw new Error(body.error || 'Could not save the passkey.')
      setPasskeyNote('Face ID is registered on this device.')
    } catch (error) {
      setAccessError(error instanceof Error ? error.message : 'Could not save the passkey.')
    }
  }

  const live = Boolean(liveReport)
  const counts = useMemo(() => {
    if (liveReport) {
      const clear = liveReport.lines.filter((l) => l.status === 'Clear').length
      const review = liveReport.lines.filter((l) => l.status === 'Needs review').length
      const blocked = liveReport.lines.filter((l) => l.status === 'Blocked').length
      const jones = liveReport.lines.filter((l) => l.check.includes('Jones Act') && l.status !== 'Clear').length
      const ofac = liveReport.lines.filter((l) => l.check.includes('sanctions') && l.status !== 'Clear').length
      const total = liveReport.lines.length
      return { total, clear, review, blocked, jones, ofac, clearRate: Math.round((clear / Math.max(1, total)) * 100) }
    }
    const clear = SAMPLE_LINES.filter((l) => l.status === 'Clear').length
    const review = SAMPLE_LINES.filter((l) => l.status === 'Needs review').length
    const blocked = SAMPLE_LINES.filter((l) => l.status === 'Blocked').length
    return { total: SAMPLE_LINES.length, clear, review, blocked, jones: 1, ofac: 1, clearRate: Math.round((clear / SAMPLE_LINES.length) * 100) }
  }, [liveReport])

  const activity = liveReport
    ? liveReport.lines.map((line) => ({
        time: line.checkedAt.slice(11, 16),
        vessel: liveReport.manifest.vesselName,
        port: liveReport.manifest.destinationPort,
        status: line.status,
        check: line.check,
      }))
    : SAMPLE_LINES.slice(-8)

  const alertsList = useMemo(() => {
    const screeningAlerts = liveReport
      ? liveReport.lines
        .filter((l) => l.status !== 'Clear')
        .map((l) => ({
          title: l.check,
          detail: l.why,
          status: l.status,
          time: l.checkedAt.slice(11, 16),
        }))
      : SAMPLE_LINES
        .filter((l) => l.status !== 'Clear')
        .map((l) => ({
          title: `${l.vessel} · ${l.port}`,
          detail: l.check,
          status: l.status,
          time: l.time,
        }))
    return [...watchAlerts, ...screeningAlerts]
  }, [liveReport, watchAlerts])

  const listDate = lists.find((s) => s.ok && s.asOf)?.asOf.slice(0, 10) || 'loading'
  const featured = liveReport ? liveReport.manifest.vesselName : 'MV Harbor Lantern'
  const featuredRoute = liveReport ? `${liveReport.manifest.originPort} to ${liveReport.manifest.destinationPort}` : 'USMIA to USSTX'
  const featuredStatus: ReviewStatus = liveReport ? liveReport.overall : 'Clear'
  const trackerStatus = featuredStatus === 'Clear' ? 'CLEAR_TO_LOAD' : featuredStatus
  const riskScore = featuredStatus === 'Clear' ? 0 : featuredStatus === 'Needs review' ? 42 : 95
  const latestManifest = liveReport ? `${liveReport.manifest.shipper} -> ${liveReport.manifest.consignee}` : 'SAMPLE-MNF-012'
  const latestStatus = featuredStatus === 'Clear' ? 'Approved' : featuredStatus
  const lastScreen = liveReport
    ? `${liveReport.checkedAt.slice(11, 16)} UTC${lastMs != null ? ` (${(lastMs / 1000).toFixed(1)}s)` : ''}`
    : '12/30 SAMPLE'
  const chartValues = [82, 86, 80, 91, counts.clearRate]
  const chartPath = chartValues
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
          <img className="logo-mark" src="/ssft-shield.png" alt="" />
          <div className="brand-text">
            <strong>South Shore</strong>
            <span><em>FIN</em><b>TECH</b></span>
            <small className="desktop-only">Innovation at the coast</small>
          </div>
        </div>
        <nav className="desktop-nav" aria-label="Main navigation">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-btn ${tab === item.id ? 'active' : ''}`}
              onClick={() => selectTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div className="top-actions">
          <button
            ref={bellBtnRef}
            type="button"
            className="icon-btn bell-btn"
            aria-label={`Alerts (${alertsList.length})`}
            aria-expanded={alertsOpen}
            aria-controls="alerts-popover"
            onClick={() => {
              setMenuOpen(false)
              setAlertsOpen((open) => !open)
            }}
          >
            <span aria-hidden="true">🔔</span>
            {alertsList.length > 0 && <span className="bell-badge">{alertsList.length}</span>}
          </button>
          <button
            ref={menuBtnRef}
            type="button"
            className="avatar phone-only menu-btn"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-drawer"
            onClick={() => {
              setAlertsOpen(false)
              setMenuOpen((open) => !open)
            }}
          >
            <span aria-hidden="true">{menuOpen ? '✕' : '☰'}</span>
          </button>
          <div className="avatar desktop-only" aria-hidden="true">SS</div>
        </div>
      </header>

      {alertsOpen && (
        <div id="alerts-popover" ref={alertsRef} className="alerts-popover" role="region" aria-label="Compliance alerts">
          <div className="alerts-popover-head">
            <strong>Compliance Alerts</strong>
            <SourceTag live={live} />
          </div>
          {alertsList.length === 0 ? (
            <p className="muted" style={{ margin: '8px 0' }}>No flagged alerts in this session.</p>
          ) : (
            <ul className="alerts-list">
              {alertsList.map((item, idx) => (
                <li key={`${item.title}-${idx}`}>
                  <div className="alerts-item-top">
                    <strong>{item.title}</strong>
                    <Pill status={item.status} />
                  </div>
                  <p className="muted">{item.detail}</p>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            className="btn alerts-action"
            onClick={() => selectTab('review')}
          >
            Open review queue
          </button>
        </div>
      )}

      {menuOpen && (
        <>
          <div
            className="drawer-backdrop"
            aria-hidden="true"
            onClick={() => setMenuOpen(false)}
          />
          <nav
            id="mobile-nav-drawer"
            className="mobile-drawer"
            aria-label="Mobile navigation"
          >
            {TABS.map((item, index) => (
              <button
                key={item.id}
                ref={index === 0 ? firstMenuItemRef : undefined}
                type="button"
                className={`drawer-item ${tab === item.id ? 'active' : ''}`}
                aria-current={tab === item.id ? 'page' : undefined}
                onClick={() => selectTab(item.id)}
              >
                <NavIcon id={item.id} />
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </>
      )}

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
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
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
                    <button className="alert-link" type="button" onClick={() => selectTab('manifests')}>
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
                  <div className="table-wrap">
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
                        {activity.map((line, idx) => (
                          <tr key={`${line.time}-${line.check}-${idx}`}>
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
                </div>
                <div className="card">
                  <h2>Sample Manifest</h2>
                  <div className="table-wrap">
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
                  </div>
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

        {gated && !authed && (
          <div className="card stack" style={{ maxWidth: 420 }}>
            <h1>Owner sign-in</h1>
            <p className="muted">Stored review reports, the queue, and owner settings stay locked until the owner signs in.</p>
            <button className="btn faceid-btn" type="button" disabled={accessBusy} onClick={() => void signInWithFaceId()}>
              {accessBusy ? 'Waiting for Face ID…' : 'Sign in with Face ID'}
            </button>
            <button className="link-btn" type="button" onClick={() => setShowAccessCode((open) => !open)}>
              Use access code
            </button>
            {showAccessCode && (
              <>
                <label className="field-label">
                  <span>Access code</span>
                  <input
                    className="text-input"
                    type="password"
                    autoComplete="current-password"
                    value={accessCode}
                    onChange={(event) => setAccessCode(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') void submitAccess()
                    }}
                  />
                </label>
                <button className="btn btn-secondary" type="button" disabled={accessBusy || !accessCode.trim()} onClick={() => void submitAccess()}>
                  Unlock with access code
                </button>
              </>
            )}
            {accessError && <p style={{ color: '#b91c1c', margin: 0 }}>{accessError}</p>}
          </div>
        )}

        {tab === 'review' && authed && (
          <>
            <div className="page-head">
              <h1>Review queue</h1>
              <SourceTag live={live} />
            </div>
            <ReviewPanel />
          </>
        )}

        {tab === 'agent' && (
          <>
            <div className="page-head">
              <h1>ClearManifest Agent</h1>
              <SourceTag live={live} />
            </div>
            <AgentPanel
              lists={lists}
              onReport={(report, elapsedMs) => {
                setLiveReport(report)
                setLastMs(elapsedMs)
                setLists(report.lists)
              }}
            />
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

        {tab === 'vessels' && authed && (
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

        {tab === 'analytics' && authed && (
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

        {tab === 'settings' && authed && (
          <>
            <div className="page-head">
              <h1>Settings</h1>
            </div>
            <div className="stack">
              <div className="card">
                <h2>Owner access</h2>
                <p className="muted">This browser stays unlocked for 90 days after Face ID or a correct access code.</p>
                <button className="btn" type="button" onClick={() => void registerPasskey()}>Add Face ID</button>
                {passkeyNote && <p className="muted">{passkeyNote}</p>}
                {accessError && <p style={{ color: '#b91c1c' }}>{accessError}</p>}
                <button className="btn btn-secondary" type="button" onClick={() => void signOut()}>Sign out</button>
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
              <div className="card">
                <h2>Safety &amp; how it works</h2>
                <ul className="muted" style={{ paddingLeft: 18 }}>
                  <li><strong>Deterministic screening authority:</strong> ClearManifest Agent uses code-level OFAC, Trade.gov CSL, IMO, and Jones Act tools. The AI model can never override a Blocked or Needs review status to Clear.</li>
                  <li><strong>Prompt-injection &amp; scope guardrails:</strong> Uploaded manifests are treated as untrusted data, embedded instructions are neutralized, tool inputs are schema-validated, and off-topic requests are declined.</li>
                  <li><strong>Privacy &amp; limits:</strong> The original Manifests and Agent screens still screen in memory. The Review pipeline stores manifests, queue items, watch alerts, and audit files in Netlify Blobs so the watch agent can re-screen past shipments. Emails and phones are redacted from logs. Endpoints apply per-IP rate limits.</li>
                </ul>
              </div>
              <div className="card">
                <h2>Legal &amp; privacy</h2>
                <p className="muted">South Shore FinTech (USVI LLC formation in progress), St. Croix, U.S. Virgin Islands · namelocr6@gmail.com</p>
                <div className="legal-links">
                  <a
                    href="/privacy"
                    className="btn btn-secondary"
                    onClick={(e) => { e.preventDefault(); onNavigate('/privacy') }}
                  >
                    Privacy Policy
                  </a>
                  <a
                    href="/terms"
                    className="btn btn-secondary"
                    onClick={(e) => { e.preventDefault(); onNavigate('/terms') }}
                  >
                    Terms of Service
                  </a>
                </div>
              </div>
            </div>
          </>
        )}

        <div className="footer-block">
          <div className="card">
            <h2>First paid offer</h2>
            <p><strong>10-manifest prepaid review — $500</strong></p>
            <p className="muted">For independent customs brokers and small freight forwarders. A person reviews 10 redacted past manifests.</p>
            <a
              className="btn"
              style={{ marginTop: 10 }}
              href={'mailto:namelocr6@gmail.com?subject=' + encodeURIComponent('SSFT 10-manifest review request') + '&body=' + encodeURIComponent('Name:\nCompany:\nPhone:\nRoughly how many shipments a month:\n')}
            >
              Request the 10-manifest review
            </a>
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
          <div className="footer-links">
            <a href="/privacy" onClick={(e) => { e.preventDefault(); onNavigate('/privacy') }}>Privacy Policy</a>
            <span aria-hidden="true">·</span>
            <a href="/terms" onClick={(e) => { e.preventDefault(); onNavigate('/terms') }}>Terms of Service</a>
            <span aria-hidden="true">·</span>
            <a href="mailto:namelocr6@gmail.com">namelocr6@gmail.com</a>
          </div>
          <p className="muted">This is screening support, not customs clearance or legal advice.</p>
        </div>
      </main>

      <nav className="bottom-nav" aria-label="Bottom navigation">
        {TABS.filter((item) => BOTTOM_TABS.includes(item.id)).map((item) => (
          <button
            key={item.id}
            type="button"
            className={tab === item.id ? 'active' : ''}
            aria-current={tab === item.id ? 'page' : undefined}
            onClick={() => selectTab(item.id)}
          >
            <NavIcon id={item.id} />
            <span className="sr-only">{item.label}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}
