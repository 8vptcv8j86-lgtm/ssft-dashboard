import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildExactIndex, matchName } from '../lib/match.ts'
import { normalizeName } from '../lib/normalize.ts'
import type { ListEntry } from '../lib/types.ts'

function entry(name: string, aliases: string[] = []): ListEntry {
  return {
    name,
    normalized: normalizeName(name),
    aliases,
    normalizedAliases: aliases.map(normalizeName),
    source: 'OFAC SDN list',
    listId: 'ofac-sdn',
  }
}

const entries = [
  entry('BANCO NACIONAL DE CUBA', ['NATIONAL BANK OF CUBA']),
  entry('AEROCARIBBEAN AIRLINES', ['AERO-CARIBBEAN']),
]
const index = buildExactIndex(entries)

describe('name matching', () => {
  it('treats an exact listed name as an exact hit', () => {
    const hit = matchName('Banco Nacional de Cuba', entries, index)
    assert.equal(hit?.kind, 'exact')
    assert.equal(hit?.entry.name, 'BANCO NACIONAL DE CUBA')
  })

  it('treats an official alias as an alias hit', () => {
    const hit = matchName('National Bank of Cuba', entries, index)
    assert.equal(hit?.kind, 'alias')
  })

  it('sends a misspelled listed name to fuzzy review', () => {
    const hit = matchName('Banco Nacionel de Cuba', entries, index)
    assert.equal(hit?.kind, 'fuzzy')
  })

  it('does not match an unrelated fictional name', () => {
    const hit = matchName('Northstar Sample Trading', entries, index)
    assert.equal(hit, null)
  })
})
