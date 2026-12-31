import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { classifyPort, evaluateJonesAct } from '../lib/jonesAct.ts'

describe('Jones Act routing', () => {
  it('classifies Miami, San Juan, and St. Croix correctly', () => {
    assert.equal(classifyPort('USMIA'), 'mainland')
    assert.equal(classifyPort('USSJU'), 'puerto-rico')
    assert.equal(classifyPort('USSTX'), 'usvi')
  })

  it('clears Miami to St. Croix under the USVI exemption', () => {
    const result = evaluateJonesAct({
      originPort: 'USMIA',
      destinationPort: 'USSTX',
      coastwiseQualified: 'no',
    })
    assert.equal(result.status, 'Clear')
    assert.match(result.matched, /55101\(b\)/)
  })

  it('flags mainland to Puerto Rico on a non-qualified vessel', () => {
    const result = evaluateJonesAct({
      originPort: 'USJAX',
      destinationPort: 'USSJU',
      coastwiseQualified: 'no',
    })
    assert.equal(result.status, 'Needs review')
    assert.match(result.matched, /55102/)
  })

  it('asks for missing coastwise qualification on a mainland to mainland leg', () => {
    const result = evaluateJonesAct({
      originPort: 'USMIA',
      destinationPort: 'USSAV',
      vesselFlag: 'Panama',
    })
    assert.equal(result.status, 'Needs review')
    assert.match(result.note, /coastwise qualification/i)
  })
})
