// Normalized provider interface. The engine speaks this dialect; each concrete
// provider translates to/from its wire format.

export interface LLMMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string
  tool_calls?: Array<{
    id: string
    type: 'function'
    function: { name: string; arguments: string }
  }>
  tool_call_id?: string
  name?: string
}

export interface LLMTool {
  type: 'function'
  function: {
    name: string
    description: string
    parameters: Record<string, unknown>
  }
}

export type LLMStreamChunk =
  | { type: 'text'; delta: string }
  | {
      type: 'tool_call_delta'
      index: number
      id?: string
      name?: string
      argumentsDelta?: string
    }
  | { type: 'done'; finishReason: string | null }

export interface ChatParams {
  model: string
  messages: LLMMessage[]
  tools?: LLMTool[]
  temperature?: number
  signal?: AbortSignal
}

export interface ProviderTest {
  ok: boolean
  version?: string
  models?: string[]
  error?: string
}

export interface Provider {
  id: string
  chat(params: ChatParams): AsyncGenerator<LLMStreamChunk, void, unknown>
  listModels(): Promise<string[]>
  test(): Promise<ProviderTest>
}

/** Thrown by providers on non-2xx responses; carries status + body. */
export class ProviderError extends Error {
  constructor(
    public status: number,
    public body: string
  ) {
    super(`Provider error ${status}: ${body.slice(0, 500)}`)
    this.name = 'ProviderError'
  }

  /** True when the model rejected the `tools` parameter (Ollama: 400). */
  get isToolsUnsupported(): boolean {
    return this.status === 400 && /does not support tools/i.test(this.body)
  }
}
