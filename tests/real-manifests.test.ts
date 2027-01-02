import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { describe, it } from 'node:test'
import { extractBillFields, hasShippingLabels } from '../lib/extractBol.js'
import { dropUnsupportedFields, imageReadability } from '../lib/readGuard.js'
import { jurisdictionHits } from '../lib/jurisdictions.js'
import { matchName, buildExactIndex } from '../lib/match.js'
import { intakeDocument } from '../lib/intake.js'
import { screenManifest } from '../lib/screen.js'

const root = path.resolve('test/fixtures/real')

describe('real manifest fixtures', () => {
  it('does not send a timeout argument the vision gateway rejects', async () => {
    const source = await readFile(new URL('../lib/llm.js', import.meta.url), 'utf8')
    const vision = source.slice(source.indexOf('async function completeVisionText'))
    assert.equal(/timeout\s*:/.test(vision), false)
    assert.match(vision, /visionTimeoutMs\(\)/)
    assert.match(source, /: 12000/)
  })

  it('does not invent parties from a black unreadable scan', async () => {
    const { createCanvas } = await import('@napi-rs/canvas')
    const canvas = createCanvas(400, 520)
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#000000'
    ctx.fillRect(0, 0, 400, 520)
    const black = canvas.toBuffer('image/jpeg')
    const readability = await imageReadability(black)
    assert.equal(readability.unreadable, true)
    const intake = await intakeDocument({
      filename: 'black.jpg',
      mime: 'image/jpeg',
      contentBase64: black.toString('base64'),
      useLlm: false,
    })
    assert.equal(intake.fields.shipper || '', '')
    assert.equal(intake.fields.consignee || '', '')
    assert.equal(intake.fields.vesselName || '', '')
    assert.equal(intake.fields.originPort || '', '')
    assert.equal(intake.fields.destinationPort || '', '')
    assert.equal(intake.manifest, null)
    assert.match((intake.warnings || []).join(' '), /couldn't read this scan/i)
    const invented = dropUnsupportedFields({
      shipper: 'MITSUBISHI ELECTRIC CORPORATION',
      consignee: 'MITSUBISHI ELECTRIC CORPORATION',
      originPort: 'TOKYO',
      destinationPort: 'NEW YORK',
      vesselName: 'HAWAII',
    }, 'Case 1:05-cv-00245-JJF-LPS Document 151-26 Filed 12/07/2007 Page 2 of 21')
    assert.equal(invented.fields.shipper, '')
    assert.equal(invented.fields.originPort, '')
    assert.ok(invented.dropped.includes('shipper'))
  })

  it('renders a scanned court exhibit as a readable page image', async () => {
    const { getDocumentProxy, renderPageAsImage } = await import('unpdf')
    const buf = await readFile(path.join(root, '01_seastar_SJUHAW215ELZ046_sanjuan_to_portelizabeth.pdf'))
    const pdf = await getDocumentProxy(new Uint8Array(buf))
    const image = await renderPageAsImage(pdf, 1, {
      canvasImport: () => import('@napi-rs/canvas'),
      width: 800,
      format: 'jpeg',
      quality: 0.7,
    })
    assert.ok(image.byteLength > 20000)
  })

  it('treats a court-stamped scan as lacking shipping labels', async () => {
    const { extractText, getDocumentProxy } = await import('unpdf')
    const buf = await readFile(path.join(root, '01_seastar_SJUHAW215ELZ046_sanjuan_to_portelizabeth.pdf'))
    const pdf = await getDocumentProxy(new Uint8Array(buf))
    const extracted = await extractText(pdf, { mergePages: true })
    assert.equal(hasShippingLabels(extracted.text), false)
    assert.ok(String(extracted.text).replace(/\s+/g, '').length > 40)
  })

  it('reads the text-layer fertilizer bill without inventing an IMO', async () => {
    const buf = await readFile(path.join(root, '08_congenbill_BL3_riohaina_to_belize.pdf'))
    const intake = await intakeDocument({
      filename: '08.pdf',
      mime: 'application/pdf',
      contentBase64: buf.toString('base64'),
      useLlm: false,
    })
    assert.match(intake.fields.shipper || '', /Fertilizer Corporation of America/i)
    assert.match(intake.fields.consignee || '', /Prosser Fertilizer/i)
    assert.match(intake.fields.vesselName || '', /BALSA/i)
    assert.match(intake.fields.originPort || '', /RIO HAINA/i)
    assert.match(intake.fields.destinationPort || '', /Belize/i)
    assert.equal(intake.fields.imo || '', '')
    assert.ok(intake.snippets?.shipper)
  })

  it('does not take the unlabeled China bill phone number as an IMO', async () => {
    const buf = await readFile(path.join(root, '09_torshare_CSSZCC170711_yantian_to_losangeles.pdf'))
    const intake = await intakeDocument({
      filename: '09.pdf',
      mime: 'application/pdf',
      contentBase64: buf.toString('base64'),
      useLlm: false,
    })
    assert.notEqual(intake.fields.imo, '9152700')
    assert.notEqual(intake.fields.imo, '9729152')
    assert.match(intake.fields.vesselName || '', /MOL BEACON/i)
    assert.match(intake.fields.shipper || '', /Torshare/i)
    assert.match(intake.fields.consignee || '', /IGLO/i)
  })

  it('rejects phone and seal numbers as IMO values', () => {
    const phone = extractBillFields('Consignee phone 380-5646375\nSeal 0032287\nVessel HUMACAO')
    assert.equal(phone.fields.imo || '', '')
    const labeled = extractBillFields('IMO 9192258')
    assert.equal(labeled.fields.imo, '9192258')
  })

  it('reads Crowley and Sea Star OCR layouts without swapping parties', () => {
    const crowley = extractBillFields([
      'Crowley Logistics, Inc',
      '2. EXPORTER (Principal or seller)',
      'RAPID OCEAN FREIGHT INC',
      '3. CONSIGNED TO',
      'SMITH FREIGHT FORWARDING',
      '4. NOTIFY PARTY / INTERMEDIATE CONSIGNEE (Name and address)',
      '7. FORWARDING AGENT',
      'Crowley Logistics, Inc',
      '14. CARRIER / VESSEL & VOYAGE',
      'CROWLEY CARIBBEAN SERVICES',
      'AS SAMANTA / CAR4037',
      '15. PORT OF LOADING / EXPORT',
      'Miami',
      '16. FOREIGN PORT OF UNLOADING (Vessel and air only)',
      'Kingston',
    ].join('\n')).fields
    assert.match(crowley.shipper, /Rapid Ocean/i)
    assert.match(crowley.consignee, /Smith Freight/i)
    assert.match(crowley.vesselName, /AS SAMANTA/i)
    assert.match(crowley.originPort, /Miami/i)
    assert.match(crowley.destinationPort, /Kingston/i)
  })

  it('reads Sea Star and Navieras scan layouts without header or terminal values', () => {
    const seaStar = extractBillFields([
      'SEA STAR LINE, LLC COMBINED INLAND / OCEAN LONG FORM BILL OF LADING',
      'SHIPPER/EXPORTER (COMPLETE NAME, ADDRESS, AND ZIP CODE)',
      'BAXTER HEALTHCARE CORP. OF PR (SJU05000)',
      'CONSIGNEE (COMPLETE NAME, ADDRESS, AND ZIP CODE)',
      'BW MONTGOMERY (USA11111)',
      'NOTIFY PARTY (COMPLETE NAME, ADDRESS, ZIP CODE, TELEPHONE AND FAX NOS.',
      'BAXTER HEALTHCARE (USA03930)',
      'VESSEL                  VOY. NO       FLAG',
      'HAWAII                  215          N          UNITED STATES',
      'PORT OF LOADING',
      'SAN JUAN, PR',
      'PORT OF DISCHARGE',
      'PORT ELIZABETH, NJ',
    ].join('\n')).fields
    assert.equal(seaStar.vesselName, 'HAWAII')
    assert.match(seaStar.consignee, /BW MONTGOMERY/)
    assert.match(seaStar.destinationPort, /PORT ELIZABETH/)

    const navieras = extractBillFields([
      'NAVIERAS',
      'HOST FAX BILL OF LADING',
      'SHIPPER EXPORTER (COMPLETE NAME & ADDRESS)',
      'BAXTER HEALTHCARE CORP',
      'CONSIGNEE NO.',
      'B01554453',
      'BAXTER HEALTHCARE CORPOR',
      'CONSIGNEE (COMPLETE NAME & ADDRESS)',
      'BAXTER HEALTHCARE CORP',
      'NORTHEAST DISTRIBUTION CENTER',
      'NOTIFY (NAME, ADDRESS, TAX/PID NO. OR NUMBERS)',
      'UPON ARRIVAL PLEASE CONTACT',
      'P COBIAN/LUIS VEGA AT',
      '787-275-3013',
      'ESSEL (SEE Cl. 2) VOYAGE NO.',
      'FLAG',
      'PORT OF LOADING',
      'VESSEL TERMINAL',
      'PORT OF DISCHARGE',
      'DESTINATION INTERMODAL',
      'ROUTING FROM DISCHARGE TERMINAL',
      'HUMACAO',
      '567N',
      'SAN JUAN',
      'PUERTO NUEVO',
      'ELIZABETH',
      'MONTGOMERY',
    ].join('\n')).fields
    assert.equal(navieras.vesselName, 'HUMACAO')
    assert.equal(navieras.originPort, 'SAN JUAN')
    assert.equal(navieras.destinationPort, 'ELIZABETH')
    assert.match(navieras.consignee, /BAXTER HEALTHCARE CORP/)
    assert.doesNotMatch(navieras.destinationPort, /INTERMODAL/)
  })

  it('leaves a blank Crowley notify party empty instead of taking the FMC number', () => {
    const fields = extractBillFields([
      '4. NOTIFY PARTY / INTERMEDIATE CONSIGNEE (Name and address)',
      'FMC: 4602NF',
      'Crowley Logistics, Inc',
      '5. DOCUMENT NUMBER',
      'CAT657645',
      '14. CARRIER / VESSEL & VOYAGE',
      'AS SAMANTA / CAR4037',
      '15. PORT OF LOADING / EXPORT',
      'Miami',
      '16. FOREIGN PORT OF UNLOADING (Vessel and air only)',
      'Kingston',
      '2. EXPORTER (Principal or seller)',
      'RAPID OCEAN FREIGHT INC',
      '3. CONSIGNED TO',
      'SMITH FREIGHT FORWARDING',
    ].join('\n')).fields
    assert.equal(fields.notifyParty || '', '')
    assert.match(fields.vesselName, /AS SAMANTA/)
  })

  it('reads a label that sits above the value', () => {
    const fields = extractBillFields('Vessel\nHAWAII\nShipper\nBaxter Healthcare Corp\nConsignee\nBW Montgomery\nPort of loading\nSan Juan\nPort of discharge\nPort Elizabeth').fields
    assert.equal(fields.vesselName, 'HAWAII')
    assert.match(fields.shipper, /Baxter/)
    assert.match(fields.originPort, /San Juan/)
  })

  it('does not match Baxter, Gardenia, or Irving on one shared word', async () => {
    const entries = [
      { name: 'BAXTER', normalized: 'BAXTER', aliases: [], normalizedAliases: [], entryType: 'vessel', source: 'OFAC SDN list', addresses: [] },
      { name: 'GARDENIA', normalized: 'GARDENIA', aliases: [], normalizedAliases: [], entryType: 'vessel', source: 'OFAC SDN list', addresses: [] },
      { name: 'IRVING', normalized: 'IRVING', aliases: [], normalizedAliases: [], entryType: 'individual', source: 'OFAC SDN list', addresses: [] },
    ]
    const index = buildExactIndex(entries)
    assert.equal(matchName('Baxter Healthcare Corp', entries, index, { role: 'shipper' }), null)
    assert.equal(matchName('SEABOARD GARDENIA', entries, index, { role: 'vessel' }), null)
    assert.equal(matchName('Beeput Irving Freight Forwarding', entries, index, { role: 'consignee' }), null)
  })

  it('keeps a clean bill Clear when IMO and notify party are absent', async () => {
    const report = await screenManifest({
      vesselName: 'AS SAMANTA',
      shipper: 'Rapid Ocean Freight Inc',
      consignee: 'Smith Freight Forwarding',
      notifyParty: '',
      originPort: 'Miami',
      destinationPort: 'Kingston',
      imo: '',
    })
    assert.equal(report.lines.find((line) => /completeness/i.test(line.check))?.status, 'Not checked')
    assert.equal(report.lines.find((line) => /Notify/i.test(line.check))?.status, 'Clear')
  })

  it('flags the reconstructed Cuba shipment as Cuba-related', async () => {
    const text = await readFile(path.join(root, '10_RECONSTRUCTED_ofac_chisu_ulaex_cuba_cienfuegos.txt'), 'utf8')
    const hits = jurisdictionHits({
      shipper: 'Union Latinoamericana de Explosivos (ULAEX)',
      originPort: 'Cienfuegos, Cuba',
      cargo: 'Cuban-origin explosives',
    }, text)
    assert.ok(hits.some((hit) => hit.id === 'cuba'))
    assert.match(hits.find((hit) => hit.id === 'cuba')?.reason || '', /Cuba-related/)
  })
})
