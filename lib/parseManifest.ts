import { parseCsv } from './csv'
import type { ManifestInput } from './types'

const FIELD_ALIASES: Record<keyof ManifestInput, string[]> = {
  vesselName: ['vesselname', 'vessel', 'vessel_name', 'ship'],
  imo: ['imo', 'imonumber', 'imo_number'],
  shipper: ['shipper', 'shippername', 'shipper_name'],
  consignee: ['consignee', 'consigneename', 'consignee_name'],
  notifyParty: ['notifyparty', 'notify', 'notify_party'],
  originPort: ['originport', 'origin', 'origin_port', 'pol', 'portofloading'],
  destinationPort: ['destinationport', 'destination', 'destination_port', 'pod', 'portofdischarge'],
  vesselFlag: ['vesselflag', 'flag', 'vessel_flag'],
  coastwiseQualified: ['coastwisequalified', 'coastwise', 'coastwise_qualified'],
}

function keyify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '')
}

function pick(record: Record<string, string>, field: keyof ManifestInput): string {
  for (const alias of FIELD_ALIASES[field]) {
    const value = record[alias]
    if (value?.trim()) return value.trim()
  }
  return ''
}

function asQualified(value: string): ManifestInput['coastwiseQualified'] {
  const normalized = value.trim().toLowerCase()
  if (['yes', 'y', 'true', 'qualified'].includes(normalized)) return 'yes'
  if (['no', 'n', 'false', 'unqualified'].includes(normalized)) return 'no'
  return 'unknown'
}

function fromRecord(record: Record<string, string>): ManifestInput {
  const vesselName = pick(record, 'vesselName')
  const shipper = pick(record, 'shipper')
  const consignee = pick(record, 'consignee')
  const originPort = pick(record, 'originPort')
  const destinationPort = pick(record, 'destinationPort')

  if (!vesselName || !shipper || !consignee || !originPort || !destinationPort) {
    throw new Error(
      'Manifest needs vessel name, shipper, consignee, origin port, and destination port.',
    )
  }

  return {
    vesselName,
    imo: pick(record, 'imo') || undefined,
    shipper,
    consignee,
    notifyParty: pick(record, 'notifyParty') || undefined,
    originPort,
    destinationPort,
    vesselFlag: pick(record, 'vesselFlag') || undefined,
    coastwiseQualified: asQualified(pick(record, 'coastwiseQualified')),
  }
}

function recordFromObject(value: Record<string, unknown>): Record<string, string> {
  const record: Record<string, string> = {}
  for (const [key, raw] of Object.entries(value)) {
    if (raw == null) continue
    record[keyify(key)] = String(raw)
  }
  return record
}

export function parseManifestText(text: string): ManifestInput {
  const trimmed = text.trim()
  if (!trimmed) throw new Error('Paste or upload a CSV or JSON manifest first.')

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const parsed = JSON.parse(trimmed) as unknown
    const row = Array.isArray(parsed) ? parsed[0] : parsed
    if (!row || typeof row !== 'object') throw new Error('JSON manifest must be an object.')
    return fromRecord(recordFromObject(row as Record<string, unknown>))
  }

  const rows = parseCsv(trimmed)
  if (rows.length < 2) throw new Error('CSV manifest needs a header row and one data row.')
  const headers = rows[0].map(keyify)
  const record: Record<string, string> = {}
  headers.forEach((header, index) => {
    record[header] = rows[1][index] ?? ''
  })
  return fromRecord(record)
}
