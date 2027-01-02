import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

const API_MODULES: Record<string, string> = {
  '/api/lists': '/api/lists.ts',
  '/api/screen': '/api/screen.ts',
  '/api/agent': '/api/agent.ts',
  '/api/intake': '/api/intake.ts',
  '/api/pipeline': '/api/pipeline.ts',
  '/api/queue': '/api/queue.ts',
  '/api/audit': '/api/audit.ts',
  '/api/watch': '/api/watch.ts',
  '/api/vessel': '/api/vessel.ts',
  '/api/login': '/api/login.ts',
  '/api/logout': '/api/logout.ts',
  '/api/session': '/api/session.ts',
  '/api/auth/enroll-window': '/api/auth-enroll-window.ts',
  '/api/auth/register-options': '/api/auth-register-options.ts',
  '/api/auth/register-verify': '/api/auth-register-verify.ts',
  '/api/auth/login-options': '/api/auth-login-options.ts',
  '/api/auth/login-verify': '/api/auth-login-verify.ts',
  '/api/auth/passkey-status': '/api/auth-passkey-status.ts',
}

function screeningApi(): Plugin {
  return {
    name: 'ssft-screening-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url || ''
        if (!url.startsWith('/api/')) return next()

        const send = (code: number, body: unknown) => {
          res.statusCode = code
          res.setHeader('Content-Type', 'application/json')
          res.end(JSON.stringify(body))
        }

        try {
          const parsed = new URL(url, 'http://localhost')
          const modulePath = API_MODULES[parsed.pathname]
          if (!modulePath) {
            send(404, { error: 'Unknown API route' })
            return
          }

          const chunks: Buffer[] = []
          for await (const chunk of req) chunks.push(Buffer.from(chunk))
          const raw = Buffer.concat(chunks).toString('utf8')
          let body: unknown = null
          if (raw) {
            try {
              body = JSON.parse(raw)
            } catch {
              body = raw
            }
          }

          const query = Object.fromEntries(parsed.searchParams.entries())
          const mod = await server.ssrLoadModule(modulePath)
          await mod.default(
            { method: req.method, query, body, headers: req.headers },
            {
              status(code: number) {
                res.statusCode = code
                return this
              },
              json(payload: unknown) {
                res.setHeader('Content-Type', 'application/json')
                res.end(JSON.stringify(payload))
              },
              setHeader(name: string, value: string) {
                res.setHeader(name, value)
              },
            },
          )
        } catch (error) {
          send(500, { error: error instanceof Error ? error.message : 'API error' })
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), screeningApi()],
})
