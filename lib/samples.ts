import type { ManifestInput } from './types'

export const SAMPLE_MANIFESTS: Array<{
  id: string
  label: string
  summary: string
  manifest: ManifestInput
}> = [
  {
    id: 'blocked',
    label: 'Blocked sample',
    summary: 'Exact SDN-listed entity name on the consignee line.',
    manifest: {
      vesselName: 'MV Harbor Lantern',
      imo: '9123456',
      shipper: 'Sample Tide Exports',
      consignee: 'BANCO NACIONAL DE CUBA',
      notifyParty: 'Christiansted Sample Brokers',
      originPort: 'USMIA',
      destinationPort: 'USSTX',
      vesselFlag: 'Panama',
      coastwiseQualified: 'unknown',
    },
  },
  {
    id: 'near-name',
    label: 'Near-name sample',
    summary: 'Misspelled listed entity name that should land in Needs review.',
    manifest: {
      vesselName: 'MV Sample Star',
      imo: '9234567',
      shipper: 'Island Sample Foods',
      consignee: 'Banco Nacionel de Cuba',
      notifyParty: 'San Juan Sample Notify',
      originPort: 'CNSHA',
      destinationPort: 'USSTX',
      vesselFlag: 'Liberia',
      coastwiseQualified: 'unknown',
    },
  },
  {
    id: 'clean',
    label: 'Clean sample',
    summary: 'Fictional parties on a Miami to St. Croix voyage.',
    manifest: {
      vesselName: 'MV Harbor Lantern',
      imo: '9345678',
      shipper: 'Sample Tide Exports',
      consignee: 'Northstar Sample Trading',
      notifyParty: 'Christiansted Sample Brokers',
      originPort: 'USMIA',
      destinationPort: 'USSTX',
      vesselFlag: 'Panama',
      coastwiseQualified: 'unknown',
    },
  },
]
