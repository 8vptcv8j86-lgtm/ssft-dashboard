import { describe, it, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import SafeMarkdown from '../src/SafeMarkdown'
import { runComplianceAgent } from '../lib/agent.js'
import { resetRateLimits } from '../lib/guardrails.js'

const render = (text: string) => renderToStaticMarkup(createElement(SafeMarkdown, { text }))

describe('Safe agent answer rendering', () => {
  it('renders bold text, bulleted and numbered lists, paragraphs, and line breaks', () => {
    const html = render(
      '**Overall Status: Blocked**\r\nFlagged findings:\r\n- **[Blocked] Consignee**: match\r\n\r\n- Second finding\n\n3. Hold shipment\n4. Request human review\n\nLine one\nLine two',
    )
    assert.ok(html.includes('<p><strong>Overall Status: Blocked</strong><br/>Flagged findings:</p>'))
    assert.ok(html.includes('<ul><li><strong>[Blocked] Consignee</strong>: match</li><li>Second finding</li></ul>'))
    assert.ok(html.includes('<ol start="3"><li>Hold shipment</li><li>Request human review</li></ol>'))
    assert.ok(html.includes('<p>Line one<br/>Line two</p>'))
    assert.equal(html.includes('**'), false)
  })

  it('escapes raw HTML and does not create links or executable elements', () => {
    const html = render(
      '<script>alert(1)<\/script>\n- **<img src=x onerror=alert(1)>**\n\n[click](javascript:alert(1)) <a href="javascript:alert(1)">x</a> **unfinished',
    )
    assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'))
    assert.ok(html.includes('<strong>&lt;img src=x onerror=alert(1)&gt;</strong>'))
    assert.equal(/<(script|img|a|iframe)\b/i.test(html), false)
    assert.ok(html.includes('**unfinished'))
    assert.equal(render(''), '<div class="agent-answer"></div>')
  })
})

describe('Agent model routing', () => {
  beforeEach(() => resetRateLimits())

  it('returns the model answer on a normal request and clears the model only on fallback', async () => {
    const models: string[] = []
    const okClient = {
      chat: { completions: { async create(request: { model: string }) {
        models.push(request.model)
        if (models.length === 1) {
          return { choices: [{ message: { role: 'assistant', content: null, tool_calls: [{
            id: 'call_1', type: 'function',
            function: { name: 'screen_party', arguments: JSON.stringify({ name: 'Banco Nacional de Cuba, Havana' }) },
          }] } }] }
        }
        return { choices: [{ message: { role: 'assistant', content: '**Overall Status: Blocked**\n- Human review is required.' } }] }
      } } },
    }
    const ok = await runComplianceAgent({ message: 'Screen Banco Nacional de Cuba, Havana', ip: '10.0.2.1', clientOverride: okClient })
    assert.equal(ok.mode, 'ai-gateway')
    assert.equal(ok.model, models[0])
    assert.equal(ok.overall, 'Blocked')
    assert.ok(ok.answer.includes('**Overall Status: Blocked**'))

    const errorClient = { chat: { completions: { async create() { throw new Error('simulated gateway error') } } } }
    const failed = await runComplianceAgent({ message: 'Screen Banco Nacional de Cuba, Havana', ip: '10.0.2.2', clientOverride: errorClient })
    assert.equal(failed.mode, 'deterministic-fallback')
    assert.equal(failed.model, null)
    assert.equal(failed.overall, 'Blocked')
  })
})
