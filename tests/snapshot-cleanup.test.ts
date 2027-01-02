
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { describe, it } from 'node:test'
import { decodeSnapshotForTest, encodeSnapshot, getListLoadInfo, getLists } from '../lib/lists.js'
import { screenManifest } from '../lib/screen.js'

describe('bundled list snapshot', () => {
  it('loads the committed snapshot instead of downloading on a cold start', async () => {
    const started = performance.now()
    const lists = await getLists()
    const elapsed = performance.now() - started
    assert.equal(getListLoadInfo().source, 'bundled')
    assert.ok(lists.entries.length > 40000, 'snapshot should contain the official list entries')
    assert.ok(elapsed < 5000, 'snapshot load took ' + Math.round(elapsed) + 'ms')
    for (const id of ['ofac-sdn', 'ofac-cons', 'trade-csl']) {
      assert.ok(lists.sources.some((source) => source.id === id && source.ok), id + ' missing from snapshot')
    }
  })

  it('screens the same way from the snapshot as the snapshot contents describe', async () => {
    const blocked = await screenManifest({
      vesselName: 'ANASTASIA',
      shipper: 'AEROCARIBBEAN AIRLINES',
      consignee: 'Banco Nacional de Cuba',
      originPort: 'Havana',
      destinationPort: 'Miami',
    })
    assert.equal(blocked.overall, 'Blocked')
    const clean = await screenManifest({
      vesselName: 'MV Harbor Lantern',
      imo: '9074729',
      shipper: 'Island Freight LLC',
      consignee: 'Cruzan Imports Inc',
      originPort: 'Miami, FL',
      destinationPort: 'Christiansted, St. Croix',
    })
    assert.notEqual(clean.overall, 'Blocked')
  })

  it('round-trips a snapshot without changing entries or sources', async () => {
    const lists = await getLists()
    const decoded = decodeSnapshotForTest(encodeSnapshot(lists))
    assert.equal(decoded.entries.length, lists.entries.length)
    assert.equal(decoded.fingerprint, lists.fingerprint)
    assert.deepEqual(decoded.sources, lists.sources)
    assert.deepEqual(decoded.entries[0], lists.entries[0])
  })
})

describe('dashboard cleanup', () => {
  it('removes sample-only pages, overselling labels, internal notes, and the review timer', async () => {
    const dashboard = await readFile(new URL('../src/Dashboard.tsx', import.meta.url), 'utf8')
    const review = await readFile(new URL('../src/ReviewPanel.tsx', import.meta.url), 'utf8')
    assert.doesNotMatch(dashboard, /id: 'vessels'|id: 'analytics'|tab === 'vessels'|tab === 'analytics'/)
    assert.doesNotMatch(dashboard, /CLEAR_TO_LOAD|System Status|'ACTIVE'|Approved/)
    assert.match(dashboard, /Lists loaded/)
    assert.match(dashboard, /No list match found/)
    assert.doesNotMatch(dashboard, /Prospect rows are target segments/)
    assert.doesNotMatch(review, /review timer|Start timer|COMPANIES_HOUSE_API_KEY/)
  })

  it('uses one alert list for the bell and the dashboard alert counts', async () => {
    const dashboard = await readFile(new URL('../src/Dashboard.tsx', import.meta.url), 'utf8')
    assert.match(dashboard, /Alerts \(\$\{alertsList\.length\}\)/)
    assert.match(dashboard, /<span>Alerts<\/span><b>\{alertsList\.length\}<\/b>/)
    assert.match(dashboard, /alert-number">\{alertsList\.length\}/)
    assert.doesNotMatch(dashboard, /<span>Alerts<\/span><b>\{counts\.blocked\}<\/b>/)
  })

  it('retries a timed-out document review once and shows progress', async () => {
    const review = await readFile(new URL('../src/ReviewPanel.tsx', import.meta.url), 'utf8')
    assert.match(review, /attempt <= 2/)
    assert.match(review, /Trying once more/)
    assert.match(review, /role="status"/)
  })
})

