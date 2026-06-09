import type { PermissionPolicy } from '../../../shared/types'

export interface ToolContext {
  workspace: string | null
  signal: AbortSignal
  /** Stream partial output to the UI (e.g. live shell stdout). */
  onOutput?: (delta: string) => void
}

export interface ToolRunResult {
  ok: boolean
  /** Text fed back to the model. */
  content: string
  /** Optional richer one-line/snippet display for the UI. */
  display?: string
  error?: string
}

export interface ToolDef {
  name: string
  description: string
  /** JSON Schema for the function parameters (OpenAI `function.parameters`). */
  parameters: Record<string, unknown>
  /** Whether the tool mutates state or runs commands (drives default policy). */
  mutating: boolean
  defaultPolicy: PermissionPolicy
  /** Human-readable risk summary shown in the approval dialog. */
  risk?(args: Record<string, unknown>): string
  run(args: Record<string, unknown>, ctx: ToolContext): Promise<ToolRunResult>
}

/** A clean, user-facing tool failure (vs. an unexpected throw). */
export class ToolError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ToolError'
  }
}
