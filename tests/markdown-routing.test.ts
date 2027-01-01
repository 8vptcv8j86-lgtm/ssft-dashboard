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

  it('screens the original submitted manifest when the model uses the submitted shorthand', async () => {
    let turns = 0
    const client = { chat: { completions: { async create() {
      turns += 1
      if (turns === 1) return { choices: [{ message: { role: 'assistant', content: null, tool_calls: [
        { id: 's1', type: 'function', function: { name: 'screen_manifest', arguments: JSON.stringify({ manifestText: 'submitted' }) } },
        { id: 's2', type: 'function', function: { name: 'generate_review_report', arguments: '{}' } },
      ] } }] }
      return { choices: [{ message: { role: 'assistant', content: '**Overall Status: Blocked**\n- Human review is required.' } }] }
    } } } }
    const manifestText = JSON.stringify({
      vesselName: 'MV Harbor Lantern', imo: '9123453', shipper: 'Sample Tide Exports',
      consignee: 'Banco Nacional de Cuba, Havana', originPort: 'USMIA', destinationPort: 'USSTX',
    })
    const res = await runComplianceAgent({ message: 'Screen this manifest', manifestText, ip: '10.0.2.3', clientOverride: client })
    assert.equal(res.mode, 'ai-gateway')
    assert.equal(res.overall, 'Blocked')
    assert.equal(res.fallback, undefined)
    assert.deepEqual(res.toolCalls.map((c: { name: string }) => c.name), ['screen_manifest', 'generate_review_report'])

    const err = Object.assign(new Error('gateway unavailable'), { status: 503, name: 'InternalServerError' })
    const failed = await runComplianceAgent({
      message: 'Screen this manifest', manifestText, ip: '10.0.2.4',
      clientOverride: { chat: { completions: { async create() { throw err } } } },
    })
    assert.equal(failed.mode, 'deterministic-fallback')
    assert.deepEqual(failed.fallback, { reason: 'model-error', httpStatus: 503, type: 'InternalServerError' })
  })
})

import http from 'node:http'

describe('Netlify generic gateway credentials', () => {
  it('uses the automatically injected generic gateway credentials when OpenAI variables are absent', async () => {
    const names = ['OPENAI_API_KEY', 'OPENAI_BASE_URL', 'NETLIFY_AI_GATEWAY_KEY', 'NETLIFY_AI_GATEWAY_URL', 'NETLIFY'];
    const saved = Object.fromEntries(names.map((n) => [n, process.env[n]]));
    let received = 0;
    let auth = '';
    const server = http.createServer((req, res) => {
      received += 1;
      auth = String(req.headers.authorization || '');
      req.resume();
      req.on('end', () => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          id: 'test', object: 'chat.completion', created: 0, model: 'gpt-4.1-mini',
          choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: 'ClearManifest Agent screens maritime manifests.' } }],
        }));
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      delete process.env.OPENAI_API_KEY;
      delete process.env.OPENAI_BASE_URL;
      delete process.env.NETLIFY;
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('No test server address');
      process.env.NETLIFY_AI_GATEWAY_KEY = 'test-gateway-token';
      process.env.NETLIFY_AI_GATEWAY_URL = 'http://127.0.0.1:' + address.port + '/.netlify/ai/';
      resetRateLimits();
      const res = await runComplianceAgent({ message: 'Explain maritime compliance screening.', ip: '10.0.2.5' });
      assert.equal(res.mode, 'ai-gateway');
      assert.equal(received, 1);
      assert.equal(auth, 'Bearer test-gateway-token');
    } finally {
      for (const n of names) {
        if (saved[n] === undefined) delete process.env[n];
        else process.env[n] = saved[n];
      }
      await new Promise<void>((resolve) => { server.close(() => resolve()); server.closeAllConnections(); });
    }
  });
});
