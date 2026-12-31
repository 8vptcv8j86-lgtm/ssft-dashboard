import { normalizeName, tokens } from './normalize'
import type { ListEntry } from './types'

export type MatchHit = {
  entry: ListEntry
  matchedName: string
  kind: 'exact' | 'alias' | 'fuzzy'
  score: number
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length

  const prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 0; i < a.length; i += 1) {
    let last = i
    prev[0] = i + 1
    for (let j = 0; j < b.length; j += 1) {
      const next = prev[j + 1]
      const cost = a[i] === b[j] ? 0 : 1
      prev[j + 1] = Math.min(prev[j + 1] + 1, prev[j] + 1, last + cost)
      last = next
    }
  }
  return prev[b.length]
}

function similarity(a: string, b: string): number {
  const max = Math.max(a.length, b.length)
  if (max === 0) return 1
  return 1 - levenshtein(a, b) / max
}

function tokenOverlap(a: string, b: string): number {
  const left = new Set(tokens(a))
  const right = new Set(tokens(b))
  if (left.size === 0 || right.size === 0) return 0
  let shared = 0
  for (const token of left) {
    if (right.has(token)) shared += 1
  }
  return shared / Math.max(left.size, right.size)
}

export function buildExactIndex(entries: ListEntry[]): Map<string, ListEntry[]> {
  const index = new Map<string, ListEntry[]>()
  const add = (key: string, entry: ListEntry) => {
    if (!key) return
    const bucket = index.get(key)
    if (bucket) bucket.push(entry)
    else index.set(key, [entry])
  }
  for (const entry of entries) {
    add(entry.normalized, entry)
    for (const alias of entry.normalizedAliases) add(alias, entry)
  }
  return index
}

export function matchName(
  query: string,
  entries: ListEntry[],
  exactIndex: Map<string, ListEntry[]>,
): MatchHit | null {
  const normalized = normalizeName(query)
  if (!normalized) return null

  const exact = exactIndex.get(normalized)
  if (exact?.length) {
    const entry = exact[0]
    const aliasHit = entry.normalized !== normalized
    return {
      entry,
      matchedName: aliasHit
        ? entry.aliases.find((alias) => normalizeName(alias) === normalized) || entry.name
        : entry.name,
      kind: aliasHit ? 'alias' : 'exact',
      score: 1,
    }
  }

  let best: MatchHit | null = null
  const queryTokens = tokens(normalized)

  for (const entry of entries) {
    const candidates = [entry.normalized, ...entry.normalizedAliases]
    for (const candidate of candidates) {
      if (!candidate) continue
      if (Math.abs(candidate.length - normalized.length) > 6) continue

      const candidateTokens = tokens(candidate)
      const sharesToken = queryTokens.some((token) => candidateTokens.includes(token))
      if (!sharesToken && Math.min(candidate.length, normalized.length) > 8) continue

      const score = Math.max(similarity(normalized, candidate), tokenOverlap(normalized, candidate))
      const closeEdit =
        levenshtein(normalized, candidate) <= 2 && Math.min(normalized.length, candidate.length) >= 8
      if (score < 0.86 && !closeEdit) continue

      if (!best || score > best.score) {
        best = {
          entry,
          matchedName: candidate === entry.normalized ? entry.name : candidate,
          kind: 'fuzzy',
          score,
        }
      }
    }
  }

  return best
}
