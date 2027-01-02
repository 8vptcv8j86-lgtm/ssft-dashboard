import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('the page hides the Netlify-injected floating badge and disables its pointer events', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  const style = html.match(/<style id="disable-netlify-badge">([\s\S]*?)<\/style>/)
  assert.ok(style, 'index.html must contain the badge suppression rule')
  assert.match(style[1], /html body iframe#nl-badge-frame/)
  assert.match(style[1], /display:\s*none\s*!important/)
  assert.match(style[1], /visibility:\s*hidden\s*!important/)
  assert.match(style[1], /pointer-events:\s*none\s*!important/)
})
