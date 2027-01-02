import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { screenManifest } from '../lib/screen.js'
import { checkVesselAndOwnership } from '../lib/vesselCheck.js'
import { isReadableVesselName } from '../lib/vesselName.js'

const cleanParties = {
  shipper: 'Sample Tide Exports',
  consignee: 'Island Delivery Services',
  originPort: 'USMIA',
  destinationPort: 'USSTX',
}

describe('vessel name sanity and false clears', () => {
  it('treats VOY. NO FLAG and DESTINATION INTERMODAL as unread vessel names', () => {
    assert.equal(isReadableVesselName('VOY. NO FLAG'), false)
    assert.equal(isReadableVesselName('DESTINATION INTERMODAL'), false)
    assert.equal(isReadableVesselName(''), false)
    assert.equal(isReadableVesselName('HAWAII'), true)
  })

  it('never Clears a scan whose vessel field is VOY. NO FLAG', async () => {
    const report = await screenManifest({
      ...cleanParties,
      vesselName: 'VOY. NO FLAG',
    })
    assert.equal(report.overall, 'Needs review')
    assert.notEqual(report.overall, 'Clear')
    assert.equal(report.reason, "Vessel name couldn't be read")
    assert.ok(report.lines.some((line) => line.why === "Vessel name couldn't be read" && line.status === 'Needs review'))
  })

  it('shows Not checked for blank owner, manager, and ownership, and still allows Clear', async () => {
    const vessel = await checkVesselAndOwnership({
      ...cleanParties,
      vesselName: 'MV Harbor Lantern',
      imo: '9345673',
    })
    assert.equal(vessel.overall, 'Clear')
    const owner = vessel.findings.find((line) => line.check === 'Vessel owner sanctions screen')
    const manager = vessel.findings.find((line) => line.check === 'Vessel manager sanctions screen')
    const ownership = vessel.findings.find((line) => line.check === 'OFAC 50% rule')
    assert.equal(owner?.status, 'Not checked')
    assert.equal(manager?.status, 'Not checked')
    assert.equal(ownership?.status, 'Not checked')
  })

  it('says which checks were not run when the overall verdict is Clear', async () => {
    const report = await screenManifest({
      ...cleanParties,
      vesselName: 'MV Harbor Lantern',
      imo: '9345673',
      vesselOwner: 'Sample Harbor Holdings',
    })
    assert.equal(report.overall, 'Clear')
    assert.match(report.reason || '', /Vessel was read and the parties screened clean/)
    assert.match(report.reason || '', /Checks not run/)
    assert.match(report.reason || '', /vessel manager/)
  })
})
