import { evaluateJonesAct } from './jonesAct'
import { getLists } from './lists'
import { buildExactIndex, matchName } from './match'
import type { ManifestInput, ReviewStatus, ScreeningLine, ScreeningReport } from './types'

function nowStamp(): string {
  return new Date().toISOString().replace('T', ' ').replace(/\.\d+Z$/, ' UTC')
}

function worse(current: ReviewStatus, next: ReviewStatus): ReviewStatus {
  const rank = { Clear: 0, 'Needs review': 1, Blocked: 2 }
  return rank[next] > rank[current] ? next : current
}

function partyLine(
  role: string,
  value: string | undefined,
  lists: Awaited<ReturnType<typeof getLists>>,
  exactIndex: ReturnType<typeof buildExactIndex>,
  checkedAt: string,
): ScreeningLine {
  if (!value?.trim()) {
    return {
      check: `${role} sanctions screen`,
      flag: 'Name missing',
      why: `${role} is blank, so the official lists cannot be checked for that party.`,
      matched: lists.sources.filter((source) => source.ok).map((source) => source.name).join('; '),
      status: 'Needs review',
      note: `Add the ${role.toLowerCase()} name and rerun the screen.`,
      checkedAt,
    }
  }

  const hit = matchName(value, lists.entries, exactIndex)
  const sourceLine = lists.sources
    .filter((source) => source.ok)
    .map((source) => `${source.name} as of ${source.asOf}`)
    .join('; ')

  if (!hit) {
    return {
      check: `${role} sanctions screen`,
      flag: 'None',
      why: `${role} “${value}” did not match a primary name or alias on the loaded official lists.`,
      matched: sourceLine,
      status: 'Clear',
      note: 'No list hit for this name. This is screening support only.',
      checkedAt,
    }
  }

  const listLabel = `${hit.entry.source}${hit.entry.program ? ` / ${hit.entry.program}` : ''}`
  if (hit.kind === 'exact' || hit.kind === 'alias') {
    return {
      check: `${role} sanctions screen`,
      flag: hit.kind === 'alias' ? 'Alias match' : 'Exact list match',
      why: `${role} “${value}” matches ${hit.kind === 'alias' ? 'an alias' : 'the listed name'} “${hit.matchedName}” on an official screening list.`,
      matched: `${listLabel} — ${hit.entry.name}`,
      status: 'Blocked',
      note: 'Do not treat this as cleared. A person should confirm the listed party before any further step.',
      checkedAt,
    }
  }

  return {
    check: `${role} sanctions screen`,
    flag: 'Near-name match',
    why: `${role} “${value}” is close to listed name “${hit.entry.name}” but is not an exact match. Score ${hit.score.toFixed(2)}.`,
    matched: `${listLabel} — ${hit.entry.name}`,
    status: 'Needs review',
    note: 'Hold for a person to compare the full legal name and identifiers.',
    checkedAt,
  }
}

export async function screenManifest(manifest: ManifestInput): Promise<ScreeningReport> {
  const checkedAt = nowStamp()
  const lists = await getLists()
  const exactIndex = buildExactIndex(lists.entries)
  const jones = evaluateJonesAct(manifest)

  const lines: ScreeningLine[] = [
    {
      check: 'Jones Act coastwise check',
      flag: jones.flag,
      why: jones.why,
      matched: jones.matched,
      status: jones.status,
      note: jones.note,
      checkedAt,
    },
    partyLine('Vessel', manifest.vesselName, lists, exactIndex, checkedAt),
    partyLine('Shipper', manifest.shipper, lists, exactIndex, checkedAt),
    partyLine('Consignee', manifest.consignee, lists, exactIndex, checkedAt),
    partyLine('Notify party', manifest.notifyParty, lists, exactIndex, checkedAt),
  ]

  if (!manifest.imo?.trim()) {
    lines.push({
      check: 'Manifest completeness check',
      flag: 'Incomplete record',
      why: 'The IMO number is missing, so vessel identity cannot be confirmed beyond the name.',
      matched: 'Internal completeness rule — vessel IMO',
      status: 'Needs review',
      note: 'Add the IMO number if it is available, then rerun the screen.',
      checkedAt,
    })
  } else {
    lines.push({
      check: 'Manifest completeness check',
      flag: 'None',
      why: `IMO ${manifest.imo.trim()} is present on this manifest.`,
      matched: 'Internal completeness rule — vessel IMO',
      status: 'Clear',
      note: 'IMO was provided. This demo does not look up IMO registries.',
      checkedAt,
    })
  }

  const failedLists = lists.sources.filter((source) => !source.ok)
  if (failedLists.length) {
    lines.push({
      check: 'List load check',
      flag: 'List download problem',
      why: `One or more official lists did not load: ${failedLists.map((source) => source.name).join(', ')}.`,
      matched: failedLists.map((source) => source.error || source.name).join('; '),
      status: 'Needs review',
      note: 'Do not treat a clear name result as complete while a required list is missing.',
      checkedAt,
    })
  }

  return {
    manifest,
    overall: lines.reduce<ReviewStatus>((status, line) => worse(status, line.status), 'Clear'),
    checkedAt,
    lists: lists.sources,
    lines,
  }
}
