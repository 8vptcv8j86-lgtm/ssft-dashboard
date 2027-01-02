import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildContactIndex, extractContacts, matchAddress, matchEmail, matchPhone, matchPhones } from '../lib/contacts.js'
import { validateImo } from '../lib/imo.js'
import { buildLocationSet } from '../lib/locations.js'
import { buildExactIndex, matchName } from '../lib/match.js'
import { normalizeName } from '../lib/normalize.js'
import { parseManifestText } from '../lib/parseManifest.js'
import { SAMPLE_MANIFESTS } from '../lib/samples.js'
import { screenManifest } from '../lib/screen.js'

function entry(name: string, aliases: string[] = [], entryType = 'Entity', extra: Record<string, unknown> = {}) {
  return {
    name,
    normalized: normalizeName(name),
    aliases,
    normalizedAliases: aliases.map(normalizeName),
    source: 'OFAC SDN list',
    listId: 'ofac-sdn',
    program: '',
    entryType,
    addresses: [],
    phones: [],
    emails: [],
    ...extra,
  }
}

describe('IMO check digit', () => {
  it('rejects 0000000 and other repeated digits', () => {
    assert.equal(validateImo('0000000').valid, false)
    assert.equal(validateImo('1111111').valid, false)
  })
  it('accepts a real IMO number with a correct check digit', () => {
    assert.equal(validateImo('9074729').valid, true)
    assert.equal(validateImo('IMO 9074729').valid, true)
  })
  it('rejects a wrong check digit or wrong length', () => {
    assert.equal(validateImo('9123456').valid, false)
    assert.equal(validateImo('123456').valid, false)
  })
  it('uses valid IMO numbers in the sample manifests', () => {
    for (const sample of SAMPLE_MANIFESTS) assert.equal(validateImo(sample.manifest.imo).valid, true, sample.id)
  })
})

describe('manifest contact fields', () => {
  it('reads optional phone, email, and address fields per party', () => {
    const manifest = parseManifestText(JSON.stringify({
      vesselName: 'MV Harbor Lantern',
      shipper: 'Huizhou Youli Fushi Co., Ltd',
      shipperEmail: 'yk@yolimachine.com',
      shipperPhone: '8615815351839',
      consignee: 'Northstar Sample Trading',
      consigneeAddress: '123 Main St, Christiansted, USVI',
      notifyParty: 'Christiansted Sample Brokers',
      notifyPartyEmail: 'ops@example.com',
      originPort: 'USMIA',
      destinationPort: 'USSTX',
    })) as Record<string, unknown>
    assert.equal(manifest.shipperEmail, 'yk@yolimachine.com')
    assert.equal(manifest.shipperPhone, '8615815351839')
    assert.equal(manifest.consigneeAddress, '123 Main St, Christiansted, USVI')
    assert.equal(manifest.notifyPartyEmail, 'ops@example.com')
  })
})

describe('dynamic location derivation', () => {
  it('derives city and country tokens from entry addresses plus the full country list', () => {
    const locs = buildLocationSet([
      entry('TEST ENTITY', [], 'Entity', { addresses: ['No. 11 Dongpo Rd, Huizhou City, Guangdong, China'] }),
    ])
    assert.equal(locs.has('HUIZHOU'), true)
    assert.equal(locs.has('GUANGDONG'), true)
    assert.equal(locs.has('CHINA'), true)
    assert.equal(locs.has('JAMAICA'), true)
    assert.equal(locs.has('STREET'), false)
  })
})

const live = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.SSFT_OFFLINE ? null : await screenManifest({
  vesselName: 'MV Harbor Lantern',
  imo: '9074729',
  shipper: 'Sample Tide Exports',
  consignee: 'Northstar Sample Trading',
  notifyParty: 'Christiansted Sample Brokers',
  originPort: 'USMIA',
  destinationPort: 'USSTX',
  vesselFlag: 'Panama',
  coastwiseQualified: 'unknown',
}).catch(() => null)

describe('screening against the official lists', { skip: !live || live.lists.some((s: { ok: boolean }) => !s.ok) }, () => {
  const base = {
    vesselName: 'MV Harbor Lantern',
    imo: '9074729',
    shipper: 'Sample Tide Exports',
    consignee: 'Northstar Sample Trading',
    notifyParty: 'Christiansted Sample Brokers',
    originPort: 'USMIA',
    destinationPort: 'USSTX',
    vesselFlag: 'Panama',
    coastwiseQualified: 'unknown' as const,
  }
  const line = (report: Awaited<ReturnType<typeof screenManifest>>, prefix: string) => {
    const found = report.lines.find((l) => l.check.startsWith(prefix))
    assert.ok(found, prefix)
    return found!
  }

  const missed: Array<[string, string[]]> = [
    ['Huizhou Youli Fushi Co., Ltd', ['Needs review', 'Blocked']],
    ['Youli Fushi', ['Needs review', 'Blocked']],
    ['Youli Fushi Co Ltd', ['Needs review', 'Blocked']],
    ['Banco Nacional de Cuba, Havana', ['Blocked']],
    ['Banco Nacional de Cuba Havana Cuba', ['Blocked']],
    ['BANCO NACIONAL DE CUBA - HAVANA', ['Blocked']],
    ['Banco Nacional de Cuba (Havana)', ['Blocked']],
    ['Cuba Banco Nacional de', ['Blocked']],
    ['Banco Nacional de Cuba S.A.', ['Blocked']],
    ['Islamic Republic of Iran Shipping Lines, Tehran', ['Blocked']],
  ]
  for (const [name, allowed] of missed) {
    it('flags ' + name, async () => {
      const report = await screenManifest({ ...base, consignee: name })
      assert.ok(allowed.includes(line(report, 'Consignee').status), line(report, 'Consignee').status)
    })
  }

  it('keeps exact, alias, and misspelled Banco Nacional results', async () => {
    assert.equal(line(await screenManifest({ ...base, consignee: 'BANCO NACIONAL DE CUBA' }), 'Consignee').status, 'Blocked')
    assert.equal(line(await screenManifest({ ...base, consignee: 'National Bank of Cuba' }), 'Consignee').status, 'Blocked')
    assert.equal(line(await screenManifest({ ...base, consignee: 'Banco Nacionel de Cuba' }), 'Consignee').status, 'Needs review')
  })

  it('sends the common name Mohammed Ali to review, not Blocked', async () => {
    const report = await screenManifest({ ...base, consignee: 'Mohammed Ali' })
    assert.equal(line(report, 'Consignee').status, 'Needs review')
  })

  const clearControls = [
    'Maria Rodriguez',
    'Sunrise International',
    'Island Delivery Services',
    'Stevenson Formel Freight',
    'Northstar Sample Trading',
    'John Smith',
    'Ahmed Hassan',
    'Caribbean Shipping Lines',
    'Global Trading Company',
  ]
  for (const name of clearControls) {
    it('clears control ' + name, async () => {
      const report = await screenManifest({ ...base, consignee: name })
      assert.equal(line(report, 'Consignee').status, 'Clear')
    })
  }

  it('clears Island Delivery Services on the Miami to St. Croix route', async () => {
    const report = await screenManifest({ ...base, consignee: 'Island Delivery Services' })
    assert.equal(line(report, 'Consignee').status, 'Clear')
    assert.equal(line(report, 'Jones Act').status, 'Clear')
    // No vessel owner on this manifest, so the owner check did not happen and the report cannot be Clear.
    assert.equal(report.overall, 'Needs review')
  })

  it('flags IMO 0000000 as invalid', async () => {
    const report = await screenManifest({ ...base, imo: '0000000', consignee: 'Island Delivery Services' })
    assert.equal(line(report, 'Manifest completeness').flag, 'Invalid IMO')
    assert.equal(line(report, 'Manifest completeness').status, 'Needs review')
  })

  it('blocks the Youli email and shows all listed parties for the shared Youli phone', async () => {
    const email = await screenManifest({ ...base, shipper: 'Huizhou Youli Fushi Co., Ltd', shipperEmail: 'yk@yolimachine.com' })
    assert.equal(line(email, 'Shipper email').status, 'Blocked')
    assert.match(line(email, 'Shipper email').flag, /shipper email/i)
    assert.match(line(email, 'Shipper email').matched, /YOULI TECHNOLOGY DEVELOPMENT/)

    const phone = await screenManifest({ ...base, shipper: 'Huizhou Youli Fushi Co., Ltd', shipperPhone: '+86 158 1535 1839' })
    const phoneLine = line(phone, 'Shipper phone')
    assert.equal(phoneLine.status, 'Blocked')
    assert.match(phoneLine.flag, /shipper phone/i)
    assert.match(phoneLine.matched, /YOULI TECHNOLOGY DEVELOPMENT/)
    assert.match(phoneLine.matched, /GUO, Chunyan/)
    assert.match(phoneLine.matched, /GUO, Ruiguang/)
    assert.match(phoneLine.matched, /GUO, Yunnian/)

    const embedded = await screenManifest({ ...base, shipper: 'Huizhou Youli Fushi yk@yolimachine.com' })
    assert.equal(line(embedded, 'Shipper email').status, 'Blocked')
  })

  it('matches a listed street address and ignores a bare city', async () => {
    const hit = await screenManifest({ ...base, shipper: 'Some Trading Co', shipperAddress: 'Rm No. 13, 16/F, Unit 2 Huatingge, No. 11 Dongpo Rd, Huizhou City, Guangdong Province, 516001, CN' })
    assert.notEqual(line(hit, 'Shipper address').status, 'Clear')
    const city = await screenManifest({ ...base, shipper: 'Some Trading Co', shipperAddress: 'Havana, Cuba' })
    assert.equal(city.lines.some((l) => l.check.startsWith('Shipper address')), false)
  })

  it('keeps the three built-in samples Blocked, Needs review, and Clear', async () => {
    // The clean sample has no vessel owner, so under the missing-data rule it is Needs review, not Clear.
    const expected: Record<string, string> = { blocked: 'Blocked', 'near-name': 'Needs review', clean: 'Needs review' }
    for (const sample of SAMPLE_MANIFESTS) {
      const report = await screenManifest(sample.manifest)
      assert.equal(report.overall, expected[sample.id], sample.id)
    }
  })

  it('screens a manifest in about a second after the lists load', async () => {
    await screenManifest(base)
    const times: number[] = []
    for (let i = 0; i < 5; i += 1) {
      const t = performance.now()
      await screenManifest({ ...base, consignee: 'Island Delivery Services' })
      times.push(performance.now() - t)
    }
    const worst = Math.max(...times)
    assert.ok(worst < 1000, 'worst ms ' + worst.toFixed(0))
  })
})

describe('contact helpers', () => {
  it('extracts an email and phone written inside a party field', () => {
    const found = extractContacts('Huizhou Youli Fushi 86 158 1535 1839 yk@yolimachine.com')
    assert.deepEqual(found.emails, ['yk@yolimachine.com'])
    assert.deepEqual(found.phones, ['8615815351839'])
  })
  it('returns all listed parties sharing a phone number', () => {
    const entries = [
      entry('YOULI TECHNOLOGY DEVELOPMENT CO., LTD.', ['YOLI MACHINE'], 'Entity', {
        emails: ['yk@yolimachine.com'],
        phones: ['8615815351839'],
        addresses: ['Rm No. 13, 16/F, Unit 2 Huatingge, No. 11 Dongpo Rd, Huizhou City, Guangdong Province, 516001, CN'],
      }),
      entry('GUO, Chunyan', [], 'Individual', {
        phones: ['8615815351839'],
      }),
    ]
    const index = buildContactIndex(entries)
    assert.equal(matchEmail('YK@YoliMachine.com', index)?.name, 'YOULI TECHNOLOGY DEVELOPMENT CO., LTD.')
    assert.equal(matchPhone('15815351839', index)?.name, 'YOULI TECHNOLOGY DEVELOPMENT CO., LTD.')
    assert.equal(matchPhones('15815351839', index).length, 2)
    assert.equal(matchAddress('Huizhou, Guangdong', index), null)
    assert.ok(matchName('Banco Nacional de Cuba', entries, buildExactIndex(entries)) === null)
  })
})
