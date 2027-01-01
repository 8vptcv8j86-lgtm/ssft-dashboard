type Handler = (
  req: { method?: string; query?: Record<string, string>; body?: unknown; headers?: Record<string, string | string[] | undefined> },
  res: { status: (code: number) => unknown; json: (body: unknown) => void; setHeader: (name: string, value: string) => void },
) => Promise<void>

export function wrap(handler: Handler) {
  return async (req: Request) => {
    const url = new URL(req.url)
    const query = Object.fromEntries(url.searchParams.entries())
    let body: unknown = null
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      const text = await req.text()
      if (text) {
        try {
          body = JSON.parse(text)
        } catch {
          body = text
        }
      }
    }
    const headers: Record<string, string> = {}
    req.headers.forEach((value, key) => {
      headers[key] = value
    })
    let statusCode = 200
    let payload: unknown = {}
    const resHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    }
    const res = {
      status(code: number) {
        statusCode = code
        return this
      },
      json(bodyOut: unknown) {
        payload = bodyOut
      },
      setHeader(name: string, value: string) {
        resHeaders[name] = value
      },
    }
    await handler({ method: req.method, query, body, headers }, res)
    return new Response(JSON.stringify(payload), { status: statusCode, headers: resHeaders })
  }
}
