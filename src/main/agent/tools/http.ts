import type { ToolDef } from './types'
import { truncate } from './util'

export const httpTools: ToolDef[] = [
  {
    name: 'http_fetch',
    description:
      'Fetch an http(s) URL (GET by default) and return the status and body (truncated). Useful for reading docs, APIs, or raw files.',
    parameters: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Absolute http(s) URL.' },
        method: { type: 'string', description: 'HTTP method. Default GET.' },
        headers: { type: 'object', description: 'Optional request headers as a JSON object.' },
        body: { type: 'string', description: 'Optional request body (for POST/PUT).' }
      },
      required: ['url']
    },
    // Network egress can leak data, so default to asking.
    mutating: false,
    defaultPolicy: 'ask',
    risk: (a) => `HTTP ${String(a.method ?? 'GET')} ${a.url}`,
    async run(args, ctx) {
      const url = String(args.url ?? '')
      if (!/^https?:\/\//i.test(url)) {
        return { ok: false, content: '', error: 'url must be an absolute http(s) URL.' }
      }
      try {
        const res = await fetch(url, {
          method: String(args.method ?? 'GET'),
          headers: (args.headers as Record<string, string>) ?? undefined,
          body: args.body != null ? String(args.body) : undefined,
          signal: ctx.signal
        })
        const raw = await res.text()
        const { text, truncated } = truncate(raw, 40_000)
        return {
          ok: res.ok,
          content: `HTTP ${res.status} ${res.statusText}\n\n${text}${truncated ? '\n[... truncated ...]' : ''}`,
          display: `${res.status} · ${url.slice(0, 60)}`
        }
      } catch (err: any) {
        return { ok: false, content: '', error: err?.message ?? String(err) }
      }
    }
  }
]
