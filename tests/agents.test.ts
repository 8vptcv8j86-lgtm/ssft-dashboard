import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { validateImo } from '../lib/imo.js'
import { aggregateOwnership } from '../lib/ownership.js'
import { parseListRemarks } from '../lib/remarks.js'
import { heuristicExtract, intakeDocument } from '../lib/intake.js'
import { investigateHits } from '../lib/investigate.js'
import { buildAuditRecord, computeAuditHash, verifyAuditRecord } from '../lib/audit.js'
import { resetMemoryStore } from '../lib/store.js'
import { screenManifest } from '../lib/screen.js'
import { runReviewPipeline, signOffQueueItem } from '../lib/pipeline.js'
import { checkVesselAndOwnership } from '../lib/vesselCheck.js'
import { bandToPercent } from '../lib/ownershipLookup.js'
import { scoreOcrText } from '../lib/ocr.js'
import { emailConfigured } from '../lib/email.js'
import { matchName, buildExactIndex } from '../lib/match.js'
import { normalizeName } from '../lib/normalize.js'

process.env.SSFT_STORE = 'memory'

describe('IMO checksum', () => {
  it('accepts a valid IMO and rejects a bad check digit', () => {
    assert.equal(validateImo('9074729').valid, true)
    assert.equal(validateImo('9074720').valid, false)
  })
})

describe('OFAC 50 percent rule aggregation', () => {
  it('blocks when listed owners together hold 50 percent or more', () => {
    const result = aggregateOwnership([
      { owner: 'Blocked Owner A', percent: 30, blocked: true },
      { owner: 'Blocked Owner B', percent: 25, blocked: true },
      { owner: 'Unlisted Owner C', percent: 45, blocked: false },
    ])
    assert.equal(result.blockedPercent, 55)
    assert.equal(result.triggered, true)
  })

  it('does not trigger below 50 percent aggregate blocked ownership', () => {
    const result = aggregateOwnership([
      { owner: 'Blocked Owner A', percent: 20, blocked: true },
      { owner: 'Unlisted Owner C', percent: 80, blocked: false },
    ])
    assert.equal(result.triggered, false)
    assert.equal(result.blockedPercent, 20)
  })
})

describe('list remarks and matching', () => {
  it('parses date of birth, nationality, IMO, and linked parties from OFAC remarks', () => {
    const parsed = parseListRemarks('DOB 12 Jan 1970; POB Havana, Cuba; nationality Cuba; Passport A123456; Vessel Registration Identification IMO 9074729; Linked To: BANCO NACIONAL DE CUBA')
    assert.equal(parsed.dob, '12 Jan 1970')
    assert.equal(parsed.nationality, 'Cuba')
    assert.equal(parsed.vesselImo, '9074729')
    assert.ok(parsed.ids.some((id) => id.includes('A123456')))
    assert.ok(parsed.linkedTo.some((name) => /BANCO NACIONAL DE CUBA/i.test(name)))
  })

  it('still matches an exact listed name', () => {
    const entries = [{
      name: 'BANCO NACIONAL DE CUBA',
      normalized: normalizeName('BANCO NACIONAL DE CUBA'),
      aliases: [],
      normalizedAliases: [],
      source: 'OFAC SDN list',
      listId: 'ofac-sdn',
    }]
    const hit = matchName('Banco Nacional de Cuba', entries, buildExactIndex(entries))
    assert.equal(hit?.kind, 'exact')
  })
})

describe('intake extraction', () => {
  it('pulls parties, vessel, IMO, route, and cargo from a messy bill of lading', async () => {
    const text = [
      'BILL OF LADING',
      'Shipper: Island Produce LLC',
      'Consignee: Caribbean Foods Inc',
      'Notify Party: Christiansted Sample Brokers',
      'Ocean Vessel: MV Harbor Lantern',
      'IMO: 9074729',
      'Port of Loading: USMIA',
      'Port of Discharge: USSTX',
      'Description of Goods: Fresh produce, 12 pallets',
    ].join('\n')
    const fields = heuristicExtract(text)
    assert.equal(fields.shipper, 'Island Produce LLC')
    assert.equal(fields.consignee, 'Caribbean Foods Inc')
    assert.equal(fields.imo, '9074729')
    const intake = await intakeDocument({ text, filename: 'bol.txt', useLlm: false })
    assert.equal(intake.manifest?.vesselName, 'MV Harbor Lantern')
    assert.equal(intake.manifest?.destinationPort, 'USSTX')
    assert.equal(intake.fields.cargo, 'Fresh produce, 12 pallets')
  })
})

describe('audit record', () => {
  beforeEach(() => resetMemoryStore())

  it('builds a tamper-evident hash and detects later edits', async () => {
    const record = await buildAuditRecord({
      lists: [{ id: 'ofac-sdn', name: 'OFAC SDN list', asOf: '2026-12-18', recordCount: 1, ok: true }],
      input: { manifest: { vesselName: 'MV Harbor Lantern' } },
      overall: 'Clear',
      hits: [],
      previousHash: '',
    })
    assert.equal(record.hash, computeAuditHash(record))
    assert.equal(verifyAuditRecord(record).ok, true)
    const roundTrip = JSON.parse(JSON.stringify(record))
    assert.equal(verifyAuditRecord(roundTrip).ok, true)
    const tampered = { ...record, overall: 'Blocked' }
    assert.equal(verifyAuditRecord(tampered).ok, false)
  })
})

describe('hit investigator and review pipeline', () => {
  beforeEach(() => resetMemoryStore())

  it('recommends escalate for an exact listed consignee and records sign-off', async () => {
    const screening = await screenManifest({
      vesselName: 'MV Harbor Lantern',
      imo: '9123453',
      shipper: 'Sample Tide Exports',
      consignee: 'BANCO NACIONAL DE CUBA',
      notifyParty: 'Christiansted Sample Brokers',
      originPort: 'USMIA',
      destinationPort: 'USSTX',
      coastwiseQualified: 'unknown',
    })
    const investigation = await investigateHits(screening)
    assert.ok(investigation.investigations.length >= 1)
    assert.equal(investigation.investigations[0].recommendation, 'escalate')
    assert.equal(investigation.investigations[0].humanDecisionRequired, true)
    assert.ok(investigation.investigations[0].listedParty?.name)

    const item = await runReviewPipeline({
      manifest: screening.manifest,
      ownershipStakes: [
        { owner: 'Blocked Owner A', percent: 30, blocked: true },
        { owner: 'Blocked Owner B', percent: 20, blocked: true },
      ],
    })
    assert.equal(item.status, 'awaiting-signoff')
    assert.ok(item.auditId)
    const signed = await signOffQueueItem(item.id, {
      reviewerName: 'A. Reviewer',
      decision: 'Hold / Escalate',
      reason: 'Exact SDN name on the consignee line.',
    })
    assert.equal(signed.status, 'signed-off')
    assert.equal(signed.signOff.reviewerName, 'A. Reviewer')
  })

  it('keeps a screening-clean manifest Clear when ownership is not provided', async () => {
    const vessel = await checkVesselAndOwnership({
      vesselName: 'MV Harbor Lantern',
      imo: '9345673',
      shipper: 'Sample Tide Exports',
      consignee: 'Island Delivery Services',
      originPort: 'USMIA',
      destinationPort: 'USSTX',
    })
    assert.equal(vessel.overall, 'Clear')
    assert.ok(vessel.findings.some((line) => line.status === 'Not checked' && line.note === 'Not checked'))
  })

  it('still blocks when reviewer-entered blocked stakes reach 50 percent', async () => {
    const vessel = await checkVesselAndOwnership(
      {
        vesselName: 'MV Harbor Lantern',
        imo: '9345673',
        shipper: 'Sample Tide Exports',
        consignee: 'Island Delivery Services',
        originPort: 'USMIA',
        destinationPort: 'USSTX',
      },
      {
        ownershipStakes: [
          { owner: 'Blocked Owner A', percent: 30, blocked: true },
          { owner: 'Blocked Owner B', percent: 25, blocked: true },
        ],
      },
    )
    assert.equal(vessel.overall, 'Blocked')
  })
})

describe('ownership bands, OCR scoring, and email fallback', () => {
  it('maps Companies House share bands to conservative percentages', () => {
    assert.equal(bandToPercent(['ownership-of-shares-75-to-100-percent']), 75)
    assert.equal(bandToPercent(['ownership-of-shares-25-to-50-percent']), 25)
  })

  it('asks for a better scan when OCR confidence is low', () => {
    const scored = scoreOcrText('abc', 41)
    assert.equal(scored.lowConfidence, true)
    assert.match(scored.message, /clearer scan/i)
  })

  it('does not require email credentials for watch alerts', () => {
    assert.equal(emailConfigured(), false)
  })
})
