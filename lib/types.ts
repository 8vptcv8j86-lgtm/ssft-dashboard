export type ReviewStatus = 'Clear' | 'Needs review' | 'Blocked' | 'Not checked'

export type ManifestInput = {
  vesselName: string
  imo?: string
  shipper: string
  consignee: string
  notifyParty?: string
  originPort: string
  destinationPort: string
  vesselFlag?: string
  coastwiseQualified?: 'yes' | 'no' | 'unknown'
  phone?: string
  email?: string
  address?: string
  shipperPhone?: string
  shipperEmail?: string
  shipperAddress?: string
  consigneePhone?: string
  consigneeEmail?: string
  consigneeAddress?: string
  notifyPartyPhone?: string
  notifyPartyEmail?: string
  notifyPartyAddress?: string
}

export type ScreeningLine = {
  check: string
  flag: string
  why: string
  matched: string
  status: ReviewStatus
  note: string
  checkedAt: string
}

export type ListSourceInfo = {
  id: string
  name: string
  url: string
  asOf: string
  recordCount: number
  ok: boolean
  error?: string
  contentHash?: string
}

export type ScreeningReport = {
  manifest: ManifestInput
  overall: ReviewStatus
  reason?: string
  checkedAt: string
  lists: ListSourceInfo[]
  lines: ScreeningLine[]
}
