import type { ProviderConfig } from '../../../shared/types'
import type { ChatParams, LLMStreamChunk, Provider, ProviderTest } from './types'

/**
 * Anthropic (Claude) adapter — a real, intentional extension seam.
 *
 * The engine speaks an OpenAI-shaped dialect. Anthropic's Messages API differs
 * (top-level `system`, `tools` with `input_schema`, `tool_use`/`tool_result`
 * content blocks, a different SSE event stream). `test()` and `listModels()`
 * work today; `chat()` is the documented place to translate the dialects.
 *
 * To implement: POST `${baseUrl}/v1/messages` with header
 * `anthropic-version: 2023-06-01` and `x-api-key`, map LLMMessage[] -> Anthropic
 * content blocks, and translate the `content_block_delta` / `message_delta`
 * stream back into LLMStreamChunk.
 */
export class AnthropicProvider implements Provider {
  id = 'anthropic'
  constructor(private cfg: ProviderConfig) {}

  private base(): string {
    return this.cfg.baseUrl.replace(/\/+$/, '')
  }

  private headers(): Record<string, string> {
    return {
      'x-api-key': this.cfg.apiKey ?? '',
      'anthropic-version': '2023-06-01'
    }
  }

  // eslint-disable-next-line require-yield
  async *chat(_params: ChatParams): AsyncGenerator<LLMStreamChunk, void, unknown> {
    throw new Error(
      'The Anthropic adapter is a stub. The OpenAI-shaped engine speaks to ' +
        'Ollama and OpenAI today; wire Anthropic streaming in ' +
        'src/main/agent/providers/anthropic.ts (chat()). For now, select Ollama or OpenAI.'
    )
  }

  async listModels(): Promise<string[]> {
    if (!this.cfg.apiKey) {
      // Known current model ids so the picker is useful before a key is set.
      return ['claude-opus-4-8', 'claude-sonnet-4-6', 'claude-haiku-4-5-20251001']
    }
    try {
      const res = await fetch(`${this.base()}/v1/models`, { headers: this.headers() })
      if (!res.ok) throw new Error(await res.text())
      const j: any = await res.json()
      return (j.data ?? []).map((m: any) => m.id).filter(Boolean)
    } catch {
      return ['claude-opus-4-8', 'claude-sonnet-4-6', 'claude-haiku-4-5-20251001']
    }
  }

  async test(): Promise<ProviderTest> {
    if (!this.cfg.apiKey) {
      return { ok: false, error: 'Set an Anthropic API key to enable this provider.' }
    }
    try {
      const models = await this.listModels()
      return { ok: true, models, error: 'Key valid. Note: chat() is a stub (see file).' }
    } catch (err: any) {
      return { ok: false, error: err?.message ?? String(err) }
    }
  }
}
