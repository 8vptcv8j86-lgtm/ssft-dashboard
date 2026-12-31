import { emptyOfac, parseCsv } from './csv'
import { normalizeName } from './normalize'
import type { ListEntry, ListSourceInfo } from './types'

const USER_AGENT = 'Mozilla/5.0 (compatible; SSFT-Screening/1.0; +https://ssft-dashboard.vercel.app)'
const DAY_MS = 24 * 60 * 60 * 1000

const OFAC_SDN = 'https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/SDN.CSV'
const OFAC_ALT = 'https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/ALT.CSV'
const OFAC_CONS = 'https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/CONS_PRIM.CSV'
const OFAC_CONS_ALT = 'https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/exports/CONS_ALT.CSV'
const CSL_CSV = 'https://data.trade.gov/downloadable_consolidated_screening_list/v1/consolidated.csv'

export type LoadedLists = {
  loadedAt: number
  entries: ListEntry[]
  sources: ListSourceInfo[]
}

let cache: LoadedLists | null = null
let inflight: Promise<LoadedLists> | null = null

async function fetchText(url: string): Promise<{ text: string; asOf: string }> {
  const response = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'text/csv,text/plain,*/*' },
    redirect: 'follow',
  })
  if (!response.ok) {
    throw new Error(`${url} returned ${response.status}`)
  }
  const text = await response.text()
  const asOf =
    response.headers.get('last-modified') ||
    response.headers.get('date') ||
    new Date().toISOString()
  return { text, asOf }
}

async function ofacAsOf(kind: 'SdnList' | 'ConsolidatedList', fallback: string): Promise<string> {
  try {
    const response = await fetch(
      `https://sanctionslistservice.ofac.treas.gov/api/PublicationPreview/${kind}`,
      {
        method: 'POST',
        headers: {
          'User-Agent': USER_AGENT,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: '{}',
      },
    )
    if (!response.ok) return fallback
    const rows = (await response.json()) as Array<{ fileName?: string; lastUpdated?: string }>
    const hit = rows.find((row) => row.lastUpdated)
    return hit?.lastUpdated || fallback
  } catch {
    return fallback
  }
}

function addAliases(map: Map<string, string[]>, rows: string[][]) {
  for (const row of rows) {
    const id = emptyOfac(row[0])
    const alias = emptyOfac(row[3])
    if (!id || !alias) continue
    const bucket = map.get(id)
    if (bucket) bucket.push(alias)
    else map.set(id, [alias])
  }
}

function entry(
  name: string,
  aliases: string[],
  source: string,
  listId: string,
  program?: string,
  entryType?: string,
): ListEntry | null {
  const normalized = normalizeName(name)
  if (!normalized) return null
  const cleanAliases = aliases.map((alias) => alias.trim()).filter(Boolean)
  return {
    name,
    normalized,
    aliases: cleanAliases,
    normalizedAliases: cleanAliases.map(normalizeName).filter(Boolean),
    source,
    listId,
    program,
    entryType,
  }
}

function parseOfacPrimary(
  text: string,
  aliases: Map<string, string[]>,
  source: string,
  listId: string,
): ListEntry[] {
  const entries: ListEntry[] = []
  for (const row of parseCsv(text)) {
    const id = emptyOfac(row[0])
    const name = emptyOfac(row[1])
    const parsed = entry(name, aliases.get(id) ?? [], source, listId, emptyOfac(row[3]), emptyOfac(row[2]))
    if (parsed) entries.push(parsed)
  }
  return entries
}

function parseCsl(text: string): ListEntry[] {
  const rows = parseCsv(text)
  if (rows.length < 2) return []
  const headers = rows[0]
  const nameIdx = headers.indexOf('name')
  const altIdx = headers.indexOf('alt_names')
  const sourceIdx = headers.indexOf('source')
  const programIdx = headers.indexOf('programs')
  const typeIdx = headers.indexOf('type')
  const entries: ListEntry[] = []

  for (const row of rows.slice(1)) {
    const name = (row[nameIdx] ?? '').trim()
    const aliases = (row[altIdx] ?? '')
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean)
    const parsed = entry(
      name,
      aliases,
      (row[sourceIdx] ?? 'Trade.gov Consolidated Screening List').trim(),
      'trade-csl',
      (row[programIdx] ?? '').trim(),
      (row[typeIdx] ?? '').trim(),
    )
    if (parsed) entries.push(parsed)
  }
  return entries
}

async function loadFresh(): Promise<LoadedLists> {
  const sources: ListSourceInfo[] = []
  const entries: ListEntry[] = []

  const loadOfac = async (
    id: string,
    name: string,
    primaryUrl: string,
    aliasUrl: string,
    meta: 'SdnList' | 'ConsolidatedList',
  ) => {
    try {
      const [primary, aliasFile] = await Promise.all([fetchText(primaryUrl), fetchText(aliasUrl)])
      const aliasMap = new Map<string, string[]>()
      addAliases(aliasMap, parseCsv(aliasFile.text))
      const parsed = parseOfacPrimary(primary.text, aliasMap, name, id)
      const asOf = await ofacAsOf(meta, primary.asOf)
      entries.push(...parsed)
      sources.push({
        id,
        name,
        url: primaryUrl,
        asOf,
        recordCount: parsed.length,
        ok: true,
      })
    } catch (error) {
      sources.push({
        id,
        name,
        url: primaryUrl,
        asOf: '',
        recordCount: 0,
        ok: false,
        error: error instanceof Error ? error.message : 'Download failed',
      })
    }
  }

  await loadOfac('ofac-sdn', 'OFAC SDN list', OFAC_SDN, OFAC_ALT, 'SdnList')
  await loadOfac(
    'ofac-cons',
    'OFAC Consolidated (non-SDN) list',
    OFAC_CONS,
    OFAC_CONS_ALT,
    'ConsolidatedList',
  )

  try {
    const csl = await fetchText(CSL_CSV)
    const parsed = parseCsl(csl.text)
    entries.push(...parsed)
    sources.push({
      id: 'trade-csl',
      name: 'Trade.gov Consolidated Screening List',
      url: CSL_CSV,
      asOf: csl.asOf,
      recordCount: parsed.length,
      ok: true,
    })
  } catch (error) {
    sources.push({
      id: 'trade-csl',
      name: 'Trade.gov Consolidated Screening List',
      url: CSL_CSV,
      asOf: '',
      recordCount: 0,
      ok: false,
      error: error instanceof Error ? error.message : 'Download failed',
    })
  }

  if (!sources.some((source) => source.ok)) {
    throw new Error('No official screening lists could be downloaded.')
  }

  cache = { loadedAt: Date.now(), entries, sources }
  return cache
}

export async function getLists(force = false): Promise<LoadedLists> {
  if (!force && cache && Date.now() - cache.loadedAt < DAY_MS) return cache
  if (!inflight) {
    inflight = loadFresh().finally(() => {
      inflight = null
    })
  }
  return inflight
}
