// Builds data/lists-snapshot.json.gz from the official lists.
// If a download fails, the committed snapshot is kept so a build never ships partial lists.
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { getLists, encodeSnapshot } from '../lib/lists.js'

const target = new URL('../data/lists-snapshot.json.gz', import.meta.url)
const committed = new URL('../data/lists-snapshot.json.gz.b64', import.meta.url)
process.env.SSFT_LISTS_SNAPSHOT = 'off'
process.env.SSFT_LISTS_BLOBS = 'off'

await mkdir(new URL('../data/', import.meta.url), { recursive: true })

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
    // Do not fail the build. The functions download the official lists in parallel when no snapshot is bundled.
    console.error('List snapshot: no committed snapshot and download failed; functions will download lists at runtime:', error instanceof Error ? error.message : error)
  } else {
    console.log('List snapshot: kept committed snapshot; download failed.')
  }
}
