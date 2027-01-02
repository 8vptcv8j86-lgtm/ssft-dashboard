// Builds data/lists-snapshot.json.gz from the official lists.
// If a download fails, the committed snapshot is kept so a build never ships partial lists.
import { writeFile, readFile } from 'node:fs/promises'
import { getLists, encodeSnapshot } from '../lib/lists.js'

const target = new URL('../data/lists-snapshot.json.gz', import.meta.url)
const committed = new URL('../data/lists-snapshot.json.gz.b64', import.meta.url)
process.env.SSFT_LISTS_SNAPSHOT = 'off'
process.env.SSFT_LISTS_BLOBS = 'off'

let existing = null
try {
  existing = await readFile(target)
} catch {
  try {
    existing = Buffer.from((await readFile(committed, 'utf8')).replace(/\s+/g, ''), 'base64')
    await writeFile(target, existing)
  } catch {}
}

try {
  const lists = await getLists(true)
  const failed = lists.sources.filter((source) => !source.ok)
  if (failed.length && existing) {
    console.log('List snapshot: kept committed snapshot because these sources failed: ' + failed.map((s) => s.id).join(', '))
  } else {
    const gz = encodeSnapshot(lists)
    await writeFile(target, gz)
    console.log('List snapshot: wrote ' + lists.entries.length + ' entries, ' + gz.length + ' bytes')
  }
} catch (error) {
  if (!existing) {
    console.error('List snapshot: no committed snapshot and download failed:', error instanceof Error ? error.message : error)
    process.exitCode = 1
  } else {
    console.log('List snapshot: kept committed snapshot; download failed.')
  }
}
