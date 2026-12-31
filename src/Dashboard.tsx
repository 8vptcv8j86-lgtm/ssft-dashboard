import { useState } from 'react'
import ScreenPanel from './ScreenPanel'

type TabId = 'dashboard' | 'screen' | 'manifests' | 'vessels'
type ReviewStatus = 'Clear' | 'Needs review' | 'Blocked'

const TABS: { id: TabId; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'screen', label: 'Screen' },
  { id: 'manifests', label: 'Manifests' },
  { id: 'vessels', label: 'Vessels' },
]

const SAMPLE_LINES: {
  check: string
  flag: string
  why: string
  matched: string
  status: ReviewStatus
  note: string
  checkedAt: string
}[] = [
  {
    check: 'Jones Act coastwise check',
    flag: 'None',
    why: 'Cargo moved from Miami to St. Croix. Coastwise laws do not apply to the U.S. Virgin Islands, so this mainland-to-USVI voyage is not a Jones Act issue.',
    matched: '46 U.S.C. 55101(b) — coastwise laws do not apply to the Virgin Islands',
    status: 'Clear',
    note: 'Cleared. No coastwise-qualification review is required for this USVI arrival.',
    checkedAt: '2026-12-30 14:05 AST',
  },
  {
    check: 'Party name screen',
    flag: 'Near-name match',
    why: 'Consignee “Northstar Sample Trading” is close to the demo watch name “Northstar Sample Traders LLC,” but the legal names, addresses, and tax IDs do not line up.',
    matched: 'Demo watch list — near-name comparison only, not a confirmed SDN hit',
    status: 'Needs review',
    note: 'Hold for a person to compare the full legal name, address, and identifiers before anyone treats this as a match.',
    checkedAt: '2026-12-30 14:06 AST',
  },
  {
    check: 'Sanctions list screen',
    flag: 'Sanctions-list hit',
    why: 'Vessel owner “Fictional Reefline Logistics” matches a blocked name on the sample sanctions extract used in this demo.',
    matched: 'OFAC SDN list (sample extract) — Fictional Reefline Logistics',
    status: 'Blocked',
    note: 'Do not load. A human reviewer confirmed the owner name on this sample record is the blocked demo entry.',
    checkedAt: '2026-12-30 14:07 AST',
  },
  {
    check: 'Manifest completeness check',
    flag: 'Incomplete record',
    why: 'The bill of lading is missing the consignee street address and the vessel IMO number, so the screen cannot finish identity checks.',
    matched: 'Internal completeness rule — required party and vessel identifiers',
    status: 'Needs review',
    note: 'Ask the broker for the missing address and IMO number, then rerun the screen.',
    checkedAt: '2026-12-30 14:08 AST',
  },
]

const CONTACTS = [
  {
    segment: 'Independent customs brokers',
    place: 'Christiansted and Frederiksted',
    role: 'Operations manager',
  },
  {
    segment: 'Small freight forwarders',
    place: 'St. Croix and Puerto Rico lanes',
    role: 'Compliance lead',
  },
  {
    segment: 'Regional feeder carriers',
    place: 'Caribbean island hops',
    role: 'Port captain',
  },
]

function StatusPill({ status }: { status: ReviewStatus | string }) {
  const tone =
    status === 'Clear' || status === 'Clear to load'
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

function SampleReport() {
  return (
    <section className="space-y-4">
      <div>
        <p className="text-[11px] font-bold tracking-widest text-amber-700 uppercase">
          Sample screening report
        </p>
        <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight mt-1">
          Maritime Compliance Dashboard
        </h1>
        <p className="text-sm text-slate-500 mt-2 leading-relaxed">
          Demo report for one fictional manifest. Names, lists, and notes below are sample data for
          sales review, not live screening results.
        </p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold tracking-widest text-slate-400 uppercase">
              Sample manifest
            </p>
            <p className="text-lg font-extrabold text-slate-900 mt-1">SAMPLE-MNF-001</p>
          </div>
          <StatusPill status="Blocked" />
        </div>
        <dl className="mt-4 grid grid-cols-1 gap-2 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-slate-400">Vessel</dt>
            <dd className="font-medium text-slate-800 text-right">MV Harbor Lantern</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate-400">Route</dt>
            <dd className="font-medium text-slate-800 text-right">USMIA to USSTX</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate-400">Shipper</dt>
            <dd className="font-medium text-slate-800 text-right">Sample Tide Exports</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate-400">Consignee</dt>
            <dd className="font-medium text-slate-800 text-right">Northstar Sample Trading</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate-400">Owner</dt>
            <dd className="font-medium text-slate-800 text-right">Fictional Reefline Logistics</dd>
          </div>
        </dl>
        <p className="text-xs text-slate-500 mt-4 leading-relaxed">
          Overall sample result: Blocked, because the owner line hit the sample SDN extract. Other
          lines still show a clear Jones Act result, a near-name match, and an incomplete record.
        </p>
      </div>

      <div className="space-y-3">
        {SAMPLE_LINES.map((line) => (
          <article
            key={line.check}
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
      </div>
    </section>
  )
}

function OfferAndDisclaimer() {
  const [noted, setNoted] = useState(false)

  return (
    <section className="space-y-3">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
        <p className="text-[11px] font-bold tracking-widest text-slate-400 uppercase">
          First paid offer
        </p>
        <h2 className="text-lg font-extrabold text-slate-900 mt-1">
          10-manifest prepaid review — $500
        </h2>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          For independent customs brokers and small freight forwarders: send 10 redacted past
          manifests. A person reviews the screening notes and returns a written sample-style report.
        </p>
        <button
          type="button"
          onClick={() => setNoted(true)}
          className="mt-4 w-full bg-slate-900 text-white font-bold py-3 rounded-lg"
        >
          Request the 10-manifest review
        </button>
        {noted && (
          <p className="text-xs text-slate-500 mt-3 leading-relaxed">
            This demo does not take payment or submit a form. Contact South Shore FinTech to start
            the prepaid review.
          </p>
        )}
      </div>
      <p className="text-xs text-slate-500 leading-relaxed px-1">
        This is screening support, not customs clearance or legal advice.
      </p>
    </section>
  )
}

function ManifestsTab() {
  const rows = [
    {
      vessel: 'MV Harbor Lantern',
      route: 'USMIA → USSTX',
      note: 'Clear. Miami to St. Croix is not a Jones Act movement because coastwise laws do not apply to the U.S. Virgin Islands under 46 U.S.C. 55101(b).',
      status: 'Clear to load',
    },
    {
      vessel: 'MV Sample Star',
      route: 'USJAX → USSJU',
      note: 'Jones Act flag. Jacksonville to San Juan is coastwise trade, and this sample vessel is not coastwise-qualified. See 46 U.S.C. 55102.',
      status: 'Needs review',
    },
    {
      vessel: 'MV Mainland Demo',
      route: 'USMIA → USSAV',
      note: 'Jones Act flag. Miami to Savannah is a mainland U.S. to mainland U.S. movement on a non-coastwise-qualified vessel. See 46 U.S.C. 55102.',
      status: 'Needs review',
    },
    {
      vessel: 'MV Test Mariner',
      route: 'CNSHA → USSTX',
      note: 'Sanctions screen on a foreign arrival into St. Croix. This is not a Jones Act coastwise check.',
      status: 'Blocked',
    },
  ]

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Manifests</h1>
      <p className="text-sm text-slate-500 leading-relaxed">
        Sample manifests only. Jones Act flags are limited to routes where coastwise law applies.
      </p>
      <div className="space-y-3">
        {rows.map((row) => (
          <div key={row.vessel} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
            <div className="flex justify-between items-start gap-3">
              <div>
                <p className="font-bold text-slate-900">{row.vessel}</p>
                <p className="text-sm text-slate-600 mt-1">{row.route}</p>
                <p className="text-xs text-slate-500 mt-2 leading-relaxed">{row.note}</p>
              </div>
              <StatusPill status={row.status} />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function VesselsTab() {
  const rows = [
    {
      name: 'MV Harbor Lantern',
      flag: 'Panama',
      note: 'Foreign flag. A Miami to St. Croix voyage is outside the Jones Act because 46 U.S.C. 55101(b) excludes the U.S. Virgin Islands from coastwise law.',
    },
    {
      name: 'MV Sample Star',
      flag: 'Liberia',
      note: 'Not coastwise-qualified. Do not use this sample vessel for mainland U.S. to Puerto Rico cargo under 46 U.S.C. 55102.',
    },
    {
      name: 'MV Mainland Demo',
      flag: 'Marshall Islands',
      note: 'Not coastwise-qualified. Mainland U.S. port-to-port cargo on this vessel would raise a Jones Act flag.',
    },
    {
      name: 'MV Island Trader',
      flag: 'United States',
      note: 'Sample U.S.-flag vessel. Coastwise qualification still has to be confirmed before mainland or Puerto Rico coastwise moves.',
    },
  ]
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Vessels</h1>
      <p className="text-sm text-slate-500 leading-relaxed">
        Sample vessel roster. USVI calls are not treated as Jones Act coastwise voyages.
      </p>
      <div className="space-y-3">
        {rows.map((row) => (
          <div key={row.name} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
            <p className="font-bold text-slate-900">{row.name}</p>
            <p className="text-sm text-slate-600 mt-1">Flag: {row.flag}</p>
            <p className="text-xs text-slate-500 mt-2 leading-relaxed">{row.note}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

function ContactsFooter() {
  return (
    <footer className="mt-8 space-y-3">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
        <p className="text-[11px] font-bold tracking-widest text-slate-400 uppercase">Contacts</p>
        <h2 className="text-lg font-extrabold text-slate-900 mt-1">South Shore FinTech</h2>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          St. Croix, U.S. Virgin Islands. Screening support for independent customs brokers and small
          freight forwarders.
        </p>
        <p className="text-sm text-slate-600 mt-2">Christiansted operations desk</p>
      </div>
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4">
        <p className="text-[11px] font-bold tracking-widest text-slate-400 uppercase">
          Target segments
        </p>
        <p className="text-xs text-slate-500 mt-2 leading-relaxed">
          Prospect rows are target segments, not signed customers.
        </p>
        <div className="mt-3 space-y-3">
          {CONTACTS.map((row) => (
            <div key={row.segment} className="border-t border-slate-100 pt-3">
              <p className="font-bold text-slate-900 text-sm">{row.segment}</p>
              <p className="text-sm text-slate-600 mt-1">{row.place}</p>
              <p className="text-xs text-slate-400 mt-1">Typical contact: {row.role}</p>
            </div>
          ))}
        </div>
      </div>
    </footer>
  )
}

export default function Dashboard() {
  const [tab, setTab] = useState<TabId>('dashboard')

  return (
    <div className="min-h-screen bg-slate-100 font-sans">
      <header className="bg-[#0f2744] text-white px-4 pt-4 pb-3">
        <div className="flex items-start justify-between gap-3">
          <div className="shrink-0">
            <p className="text-lg font-extrabold leading-tight whitespace-nowrap">South Shore</p>
            <p className="text-xs font-bold tracking-[0.18em] text-teal-400">FINTECH</p>
          </div>
          <nav className="flex flex-wrap justify-end gap-x-4 gap-y-1 text-sm pt-1">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={tab === item.id ? 'text-white font-semibold' : 'text-slate-300'}
              >
                {item.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <div className="bg-amber-100 text-amber-900 text-xs font-medium text-center py-2 px-4 leading-relaxed">
        Sample dashboard data. Live screening uses official OFAC and Trade.gov lists. Prospect rows
        are target segments, not signed customers.
      </div>

      <main className="px-4 py-5 max-w-lg mx-auto pb-10">
        {tab === 'dashboard' && (
          <div className="space-y-5">
            <SampleReport />
            <OfferAndDisclaimer />
          </div>
        )}
        {tab === 'screen' && <ScreenPanel />}
        {tab === 'manifests' && <ManifestsTab />}
        {tab === 'vessels' && <VesselsTab />}
        <ContactsFooter />
      </main>
    </div>
  )
}
