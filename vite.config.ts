import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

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
          if (url.startsWith('/api/lists')) {
            const mod = await server.ssrLoadModule('/api/lists.ts')
            const refresh = url.includes('refresh=1') ? '1' : undefined
            await mod.default(
              { method: req.method, query: { refresh } },
              {
                status(code: number) {
                  res.statusCode = code
                  return this
                },
                json(body: unknown) {
                  res.setHeader('Content-Type', 'application/json')
                  res.end(JSON.stringify(body))
                },
                setHeader(name: string, value: string) {
                  res.setHeader(name, value)
                },
              },
            )
            return
          }

          if (url.startsWith('/api/screen')) {
            const chunks: Buffer[] = []
            for await (const chunk of req) chunks.push(Buffer.from(chunk))
            const raw = Buffer.concat(chunks).toString('utf8')
            const body = raw ? JSON.parse(raw) : null
            const mod = await server.ssrLoadModule('/api/screen.ts')
            await mod.default(
              { method: req.method, body },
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
            return
          }

          if (url.startsWith('/api/agent')) {
            const chunks: Buffer[] = []
            for await (const chunk of req) chunks.push(Buffer.from(chunk))
            const raw = Buffer.concat(chunks).toString('utf8')
            const body = raw ? JSON.parse(raw) : null
            const mod = await server.ssrLoadModule('/api/agent.ts')
            await mod.default(
              { method: req.method, body, headers: req.headers },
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
            return
          }

          send(404, { error: 'Unknown API route' })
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
