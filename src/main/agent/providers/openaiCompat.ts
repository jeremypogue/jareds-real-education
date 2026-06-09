import type { ProviderConfig } from '../../../shared/types'
import {
  type ChatParams,
  type LLMStreamChunk,
  type Provider,
  type ProviderTest,
  ProviderError
} from './types'

/**
 * Core SSE reader for the OpenAI `/chat/completions` streaming format. Ollama's
 * OpenAI-compatible endpoint speaks the same dialect, so this one function
 * drives both Ollama and OpenAI (and any compatible gateway).
 */
async function* streamChatCompletions(
  url: string,
  headers: Record<string, string>,
  body: Record<string, unknown>,
  signal?: AbortSignal
): AsyncGenerator<LLMStreamChunk, void, unknown> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ ...body, stream: true }),
    signal
  })

  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => res.statusText)
    throw new ProviderError(res.status, text)
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })

      let nl: number
      while ((nl = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, nl).trim()
        buffer = buffer.slice(nl + 1)
        if (!line || !line.startsWith('data:')) continue
        const data = line.slice(5).trim()
        if (data === '[DONE]') {
          yield { type: 'done', finishReason: 'stop' }
          return
        }
        let json: any
        try {
          json = JSON.parse(data)
        } catch {
          continue
        }
        const choice = json.choices?.[0]
        if (!choice) continue
        const delta = choice.delta ?? {}

        if (typeof delta.content === 'string' && delta.content.length) {
          yield { type: 'text', delta: delta.content }
        }
        if (Array.isArray(delta.tool_calls)) {
          for (const tc of delta.tool_calls) {
            yield {
              type: 'tool_call_delta',
              index: typeof tc.index === 'number' ? tc.index : 0,
              id: tc.id,
              name: tc.function?.name,
              argumentsDelta: tc.function?.arguments
            }
          }
        }
        if (choice.finish_reason) {
          yield { type: 'done', finishReason: choice.finish_reason }
        }
      }
    }
  } finally {
    reader.releaseLock()
  }
}

async function fetchJson(url: string, headers: Record<string, string> = {}): Promise<any> {
  const res = await fetch(url, { headers })
  if (!res.ok) throw new ProviderError(res.status, await res.text().catch(() => res.statusText))
  return res.json()
}

/** Ollama, via its OpenAI-compatible surface (+ native /api/* for health). */
export class OllamaProvider implements Provider {
  id = 'ollama'
  constructor(private cfg: ProviderConfig) {}

  /** Normalize config baseUrl to the server root (strip trailing /v1 or /). */
  private root(): string {
    return this.cfg.baseUrl.replace(/\/+$/, '').replace(/\/v1$/, '')
  }

  private headers(): Record<string, string> {
    return this.cfg.apiKey ? { Authorization: `Bearer ${this.cfg.apiKey}` } : {}
  }

  chat(params: ChatParams): AsyncGenerator<LLMStreamChunk, void, unknown> {
    const body: Record<string, unknown> = {
      model: params.model,
      messages: params.messages,
      temperature: params.temperature ?? 0.4
    }
    if (params.tools && params.tools.length) body.tools = params.tools
    return streamChatCompletions(`${this.root()}/v1/chat/completions`, this.headers(), body, params.signal)
  }

  async listModels(): Promise<string[]> {
    const j = await fetchJson(`${this.root()}/v1/models`, this.headers())
    return (j.data ?? []).map((m: any) => m.id).filter(Boolean)
  }

  async test(): Promise<ProviderTest> {
    try {
      const v = await fetchJson(`${this.root()}/api/version`, this.headers())
      const models = await this.listModels().catch(() => [])
      return { ok: true, version: v.version, models }
    } catch (err: any) {
      return { ok: false, error: err?.message ?? String(err) }
    }
  }
}

/** OpenAI (or any OpenAI-compatible gateway). baseUrl already includes /v1. */
export class OpenAIProvider implements Provider {
  id = 'openai'
  constructor(private cfg: ProviderConfig) {}

  private base(): string {
    return this.cfg.baseUrl.replace(/\/+$/, '')
  }

  private headers(): Record<string, string> {
    return { Authorization: `Bearer ${this.cfg.apiKey ?? ''}` }
  }

  chat(params: ChatParams): AsyncGenerator<LLMStreamChunk, void, unknown> {
    const body: Record<string, unknown> = {
      model: params.model,
      messages: params.messages,
      temperature: params.temperature ?? 0.4
    }
    if (params.tools && params.tools.length) body.tools = params.tools
    return streamChatCompletions(`${this.base()}/chat/completions`, this.headers(), body, params.signal)
  }

  async listModels(): Promise<string[]> {
    const j = await fetchJson(`${this.base()}/models`, this.headers())
    return (j.data ?? []).map((m: any) => m.id).filter(Boolean)
  }

  async test(): Promise<ProviderTest> {
    try {
      const models = await this.listModels()
      return { ok: true, models }
    } catch (err: any) {
      return { ok: false, error: err?.message ?? String(err) }
    }
  }
}
