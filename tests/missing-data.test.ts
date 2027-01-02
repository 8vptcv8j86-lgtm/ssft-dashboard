import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { screenManifest } from '../lib/screen.js'
import { checkVesselAndOwnership } from '../lib/vesselCheck.js'
import { isReadableVesselName } from '../lib/vesselName.js'
import { runReviewPipeline, listQueue, loadQueueItem } from '../lib/pipeline.js'
import { setJson, addToIndex } from '../lib/store.js'

const cleanParties = {
  shipper: 'Sample Tide Exports',
  consignee: 'Island Delivery Services',
  originPort: 'USMIA',
  destinationPort: 'USSTX',
}

describe('missing data is never Clear', () => {
  it('rejects form labels that can land in the vessel field', () => {
    for (const label of ['VOY. NO FLAG', 'VOY NO', 'FLAG', 'VESSEL', 'Vessel Name', 'VOYAGE NO.', 'VESSEL/VOY NO.', 'OCEAN VESSEL', 'PORT OF LOADING', 'EXPORT REFERENCES', 'B/L NO.', 'BOOKING NO.', 'PRE CARRIAGE BY', 'PLACE OF DELIVERY', 'Name of Vessel', 'not stated in source']) {
      assert.equal(isReadableVesselName(label), false, label)
    }
    for (const name of ['EL YUNQUE', 'HAWAII', 'MV Harbor Lantern', 'SEABOARD GARDENIA', 'VOYAGER', 'MSC FLAGSHIP']) {
      assert.equal(isReadableVesselName(name), true, name)
    }
  })

  it('marks a missing IMO as Not checked, not Clear', async () => {
    const report = await screenManifest({ ...cleanParties, vesselName: 'MV Harbor Lantern', vesselOwner: 'Sample Harbor Holdings' })
    const completeness = report.lines.find((line) => /completeness/i.test(line.check))
    assert.equal(completeness?.status, 'Not checked')
    assert.equal(completeness?.note, 'Not checked')
    assert.equal(report.overall, 'Needs review')
    const vessel = await checkVesselAndOwnership({ ...cleanParties, vesselName: 'MV Harbor Lantern' })
    assert.equal(vessel.findings.find((line) => line.check === 'IMO checksum')?.status, 'Not checked')
  })

  it('is Needs review when the vessel owner is missing', async () => {
    const report = await screenManifest({ ...cleanParties, vesselName: 'MV Harbor Lantern', imo: '9345673' })
    assert.equal(report.overall, 'Needs review')
    assert.match(report.reason || '', /vessel owner not checked/)
  })

  it('is Needs review when the Jones Act line is missing from a report', async () => {
    const { incompleteCheckReasons } = await import('../lib/verdict.js')
    const manifest = { ...cleanParties, vesselName: 'MV Harbor Lantern', imo: '9345673', vesselOwner: 'Sample Harbor Holdings' }
    assert.deepEqual(incompleteCheckReasons(manifest, { lines: [{ check: 'Vessel sanctions screen', status: 'Clear' }] }), ['Jones Act check missing'])
  })

  it('can still be Clear when vessel, IMO, owner, and the Jones Act check are all present', async () => {
    const manifest = { ...cleanParties, vesselName: 'MV Harbor Lantern', imo: '9345673', vesselOwner: 'Sample Harbor Holdings' }
    const report = await screenManifest(manifest)
    assert.equal(report.overall, 'Clear')
    const result = await runReviewPipeline({ manifest })
    assert.equal(result.overall, 'Clear')
  })

  it('turns the San Juan to Port Elizabeth report with VOY. NO FLAG into Needs review', async () => {
    const manifest = { vesselName: 'VOY. NO FLAG', shipper: 'Sample Shipper', consignee: 'Sample Consignee', originPort: 'SAN JUAN, PR', destinationPort: 'PORT ELIZABETH, NJ', coastwiseQualified: 'unknown' }
    const result = await runReviewPipeline({ manifest })
    assert.equal(result.overall, 'Needs review')
    assert.equal(result.screening.lines.find((line) => /Jones Act/.test(line.check))?.status, 'Needs review')
  })

  it('re-reads a stored Clear report with missing checks as Needs review without rewriting it', async () => {
    const id = 'queue_stored_clear_test'
    await setJson('queue/' + id, {
      id,
      createdAt: '2027-01-02T14:02:08.937Z',
      status: 'awaiting-signoff',
      overall: 'Clear',
      manifest: { vesselName: 'VOY. NO FLAG', shipper: 'Sample Shipper', consignee: 'Sample Consignee', originPort: 'SAN JUAN, PR', destinationPort: 'PORT ELIZABETH, NJ', coastwiseQualified: 'unknown' },
      screening: { overall: 'Clear', lines: [{ check: 'Jones Act coastwise check', status: 'Clear' }] },
    })
    await addToIndex('queue', id)
    const loaded = await loadQueueItem(id)
    assert.equal(loaded.overall, 'Needs review')
    assert.equal(loaded.storedOverall, 'Clear')
    const listed = (await listQueue()).find((row) => row.id === id)
    assert.equal(listed.overall, 'Needs review')
  })
})
