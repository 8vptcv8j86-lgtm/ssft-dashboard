export type ReviewStatus = 'Clear' | 'Needs review' | 'Blocked'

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
}

export type ScreeningReport = {
  manifest: ManifestInput
  overall: ReviewStatus
  checkedAt: string
  lists: ListSourceInfo[]
  lines: ScreeningLine[]
}

export type ListEntry = {
  name: string
  normalized: string
  aliases: string[]
  normalizedAliases: string[]
  source: string
  listId: string
  program?: string
  entryType?: string
}
