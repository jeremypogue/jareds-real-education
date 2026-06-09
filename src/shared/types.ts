// ===========================================================================
// Shared domain types — used by BOTH the Electron main process and the
// React renderer. Keep this dependency-free (no node/electron imports) so it
// can be bundled into the browser context safely.
// ===========================================================================

export type Role = 'system' | 'user' | 'assistant' | 'tool'

/** A tool invocation requested by the model. */
export interface ToolCall {
  id: string
  name: string
  /** Parsed arguments object. Raw string kept in `argumentsRaw` for fidelity. */
  arguments: Record<string, unknown>
  argumentsRaw?: string
}

/** The outcome of executing a tool. `content` is fed back to the model. */
export interface ToolResultPayload {
  toolCallId: string
  ok: boolean
  /** Text returned to the model. */
  content: string
  /** Optional richer payload for the UI (e.g. a diff, a file listing). */
  display?: string
  error?: string
}

/** One message in a conversation. Persisted to disk. */
export interface ChatMessage {
  id: string
  role: Role
  content: string
  /** Present on assistant messages that requested tools. */
  toolCalls?: ToolCall[]
  /** Present on `tool` messages — links the result back to the call. */
  toolCallId?: string
  toolName?: string
  ok?: boolean
  createdAt: number
  /** True while the message is still streaming in. */
  pending?: boolean
}

export interface Session {
  id: string
  title: string
  workspace: string | null
  model: string
  messages: ChatMessage[]
  createdAt: number
  updatedAt: number
}

/** Lightweight session header for the sidebar list. */
export interface SessionMeta {
  id: string
  title: string
  workspace: string | null
  updatedAt: number
  messageCount: number
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export type ProviderId = 'ollama' | 'openai' | 'anthropic'

export interface ProviderConfig {
  id: ProviderId
  label: string
  /** Base URL of an OpenAI-compatible (or Anthropic) endpoint. */
  baseUrl: string
  apiKey?: string
  model: string
}

/** Per-tool permission policy. */
export type PermissionPolicy = 'ask' | 'allow' | 'deny'

export interface Settings {
  provider: ProviderId
  providers: Record<ProviderId, ProviderConfig>
  /** Default workspace for new sessions. */
  workspace: string | null
  /** tool name -> policy. Tools not listed default to their declared policy. */
  permissions: Record<string, PermissionPolicy>
  /** Hard cap on agent loop iterations per user turn. */
  maxSteps: number
  /** Appended to the built-in system prompt. */
  systemPromptExtra: string
  /** Force prompt-based tool protocol even if the model claims native tools. */
  forcePromptTools: boolean
}

// ---------------------------------------------------------------------------
// Tool metadata exposed to the renderer (for display / settings)
// ---------------------------------------------------------------------------

export interface ToolInfo {
  name: string
  description: string
  /** Whether the tool mutates state / runs commands (drives default permission). */
  mutating: boolean
  defaultPolicy: PermissionPolicy
}

// ---------------------------------------------------------------------------
// Agent streaming events (main -> renderer over 'agent:event')
// ---------------------------------------------------------------------------

export type AgentEvent =
  | { type: 'run-start'; runId: string; sessionId: string }
  | { type: 'step-start'; runId: string; step: number }
  | { type: 'assistant-delta'; runId: string; messageId: string; delta: string }
  | { type: 'assistant-message'; runId: string; message: ChatMessage }
  | { type: 'tool-start'; runId: string; toolCall: ToolCall }
  | { type: 'tool-delta'; runId: string; toolCallId: string; delta: string }
  | { type: 'tool-result'; runId: string; result: ToolResultPayload; message: ChatMessage }
  | {
      type: 'approval-request'
      runId: string
      requestId: string
      toolCall: ToolCall
      risk: string
    }
  | { type: 'notice'; runId: string; level: 'info' | 'warn'; text: string }
  | {
      type: 'run-end'
      runId: string
      reason: 'done' | 'max-steps' | 'aborted' | 'error'
      error?: string
    }
  | { type: 'title'; sessionId: string; title: string }

export type ApprovalDecision = 'once' | 'always' | 'deny'

export interface ProviderTestResult {
  ok: boolean
  version?: string
  models?: string[]
  error?: string
}
