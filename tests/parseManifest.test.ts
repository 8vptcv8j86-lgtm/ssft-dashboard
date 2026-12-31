import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parseManifestText } from '../lib/parseManifest.ts'

describe('manifest parsing', () => {
  it('reads a JSON manifest', () => {
    const manifest = parseManifestText(
      JSON.stringify({
        vesselName: 'MV Harbor Lantern',
        shipper: 'Sample Tide Exports',
        consignee: 'Northstar Sample Trading',
        originPort: 'USMIA',
        destinationPort: 'USSTX',
      }),
    )
    assert.equal(manifest.vesselName, 'MV Harbor Lantern')
  })

  it('reads a CSV manifest', () => {
    const manifest = parseManifestText(
      'vesselName,shipper,consignee,originPort,destinationPort\nMV Harbor Lantern,Sample Tide Exports,Northstar Sample Trading,USMIA,USSTX\n',
    )
    assert.equal(manifest.destinationPort, 'USSTX')
  })
})
