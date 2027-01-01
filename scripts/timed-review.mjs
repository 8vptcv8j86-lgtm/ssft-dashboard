#!/usr/bin/env node
/**
 * Timed 10-manifest review helper.
 *
 * Start the app first:
 *   npm run dev
 *
 * Then:
 *   node scripts/timed-review.mjs
 *
 * The script runs the review pipeline for the 10 sample files and prints
 * elapsed time. The owner should also time a human pass in the Review tab:
 * upload or paste each sample, check the investigator/vessel findings, and
 * sign off. That human clock is the number that matters.
 */
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

const base = process.env.SSFT_BASE_URL || 'http://localhost:5173'
const samplesDir = path.join(process.cwd(), 'samples')

async function post(route, body) {
  const response = await fetch(base + route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const json = await response.json()
  if (!response.ok) throw new Error(json.error || route + ' failed')
  return json
}

const files = (await readdir(samplesDir)).filter((name) => !name.startsWith('.')).sort()
if (files.length < 10) {
  console.error('Expected 10 sample manifests in /samples.')
  process.exit(1)
}

const started = Date.now()
const results = []
for (const file of files.slice(0, 10)) {
  const text = await readFile(path.join(samplesDir, file), 'utf8')
  const payload = file.endsWith('.json')
    ? { manifest: JSON.parse(text), filename: file }
    : { text, filename: file }
  if (file.startsWith('10-')) {
    payload.ownershipStakes = [
      { owner: 'Blocked Owner A', percent: 30, blocked: true },
      { owner: 'Blocked Owner B', percent: 25, blocked: true },
    ]
    payload.vesselOwner = 'Sample Harbor Holdings'
  }
  const itemStarted = Date.now()
  const item = await post('/api/pipeline', payload)
  results.push({
    file,
    ms: Date.now() - itemStarted,
    status: item.status,
    overall: item.overall || item.error,
    queueId: item.id,
  })
}

console.log(JSON.stringify({
  base,
  manifests: results.length,
  elapsedMs: Date.now() - started,
  elapsedSec: Number(((Date.now() - started) / 1000).toFixed(1)),
  results,
  next: 'Open the Review tab, inspect each queued report, and record sign-off. Time that human pass separately.',
}, null, 2))
