import { randomUUID } from 'crypto'
import type {
  AgentEvent,
  ApprovalDecision,
  ChatMessage,
  Session,
  Settings,
  ToolCall
} from '../../shared/types'
import { setPermission } from '../config/settings'
import { buildSystemPrompt } from './prompt'
import { providerFromSettings } from './providers'
import { ProviderError, type LLMMessage } from './providers/types'
import { getTool, toOpenAITools } from './tools/registry'
import { ToolError, type ToolContext } from './tools/types'

/** Remembers, per provider+model, whether native tool calling works. */
const toolSupportCache = new Map<string, boolean>()

export interface RunDeps {
  runId: string
  session: Session
  settings: Settings
  emit: (e: AgentEvent) => void
  requestApproval: (toolCall: ToolCall, risk: string) => Promise<ApprovalDecision>
  saveSession: (s: Session) => Promise<void>
  signal: AbortSignal
}

function now(): number {
  return Date.now()
}

/** Extract a prompt-protocol tool call from assistant text, if present. */
function extractPromptToolCall(text: string): { name: string; args: Record<string, unknown> } | null {
  const candidates: string[] = []
  const fence = /```(?:tool|json)?\s*([\s\S]*?)```/g
  let m: RegExpExecArray | null
  while ((m = fence.exec(text))) candidates.push(m[1].trim())
  // Also consider the whole message as raw JSON.
  candidates.push(text.trim())

  for (let i = candidates.length - 1; i >= 0; i--) {
    try {
      const obj = JSON.parse(candidates[i])
      const name = obj.tool ?? obj.name
      if (typeof name === 'string' && obj.arguments && typeof obj.arguments === 'object') {
        return { name, args: obj.arguments }
      }
    } catch {
      /* not JSON — skip */
    }
  }
  return null
}

/** Convert persisted history into provider messages for the active mode. */
function buildMessages(session: Session, systemPrompt: string, native: boolean): LLMMessage[] {
  const out: LLMMessage[] = [{ role: 'system', content: systemPrompt }]
  for (const msg of session.messages) {
    if (msg.role === 'user') {
      out.push({ role: 'user', content: msg.content })
    } else if (msg.role === 'assistant') {
      if (native && msg.toolCalls?.length) {
        out.push({
          role: 'assistant',
          content: msg.content ?? '',
          tool_calls: msg.toolCalls.map((tc) => ({
            id: tc.id,
            type: 'function',
            function: { name: tc.name, arguments: tc.argumentsRaw ?? JSON.stringify(tc.arguments) }
          }))
        })
      } else {
        out.push({ role: 'assistant', content: msg.content ?? '' })
      }
    } else if (msg.role === 'tool') {
      if (native) {
        out.push({
          role: 'tool',
          content: msg.content,
          tool_call_id: msg.toolCallId,
          name: msg.toolName
        })
      } else {
        // Prompt mode: fold tool results back in as user turns.
        out.push({ role: 'user', content: `[result of ${msg.toolName}]\n${msg.content}` })
      }
    }
  }
  return out
}

export async function runAgent(deps: RunDeps): Promise<void> {
  const { runId, session, settings, emit, requestApproval, saveSession, signal } = deps
  const provider = providerFromSettings(settings)
  const model = settings.providers[settings.provider].model
  const cacheKey = `${settings.provider}:${model}`

  let native = !settings.forcePromptTools && toolSupportCache.get(cacheKey) !== false

  emit({ type: 'run-start', runId, sessionId: session.id })

  let step = 0
  try {
    while (step < settings.maxSteps) {
      if (signal.aborted) {
        emit({ type: 'run-end', runId, reason: 'aborted' })
        return
      }
      emit({ type: 'step-start', runId, step })

      const systemPrompt = buildSystemPrompt({
        workspace: session.workspace,
        mode: native ? 'native' : 'prompt',
        platform: process.platform,
        date: new Date().toISOString().slice(0, 10),
        extra: settings.systemPromptExtra
      })
      const messages = buildMessages(session, systemPrompt, native)

      const assistantMsgId = randomUUID()
      let assistantText = ''
      const acc = new Map<number, { id?: string; name?: string; args: string }>()

      try {
        for await (const chunk of provider.chat({
          model,
          messages,
          tools: native ? toOpenAITools() : undefined,
          signal
        })) {
          if (chunk.type === 'text') {
            assistantText += chunk.delta
            emit({ type: 'assistant-delta', runId, messageId: assistantMsgId, delta: chunk.delta })
          } else if (chunk.type === 'tool_call_delta') {
            const cur = acc.get(chunk.index) ?? { args: '' }
            if (chunk.id) cur.id = chunk.id
            if (chunk.name) cur.name = chunk.name
            if (chunk.argumentsDelta) cur.args += chunk.argumentsDelta
            acc.set(chunk.index, cur)
          }
        }
      } catch (err) {
        if (err instanceof ProviderError && err.isToolsUnsupported && native) {
          // Transparent fallback: this model can't do native tools.
          toolSupportCache.set(cacheKey, false)
          native = false
          emit({
            type: 'notice',
            runId,
            level: 'info',
            text: `Model "${model}" has no native tool calling — switched to prompt-based tools.`
          })
          continue // retry this step in prompt mode (step not incremented)
        }
        if (signal.aborted) {
          emit({ type: 'run-end', runId, reason: 'aborted' })
          return
        }
        const message = err instanceof Error ? err.message : String(err)
        emit({ type: 'run-end', runId, reason: 'error', error: message })
        return
      }

      if (native) toolSupportCache.set(cacheKey, true)

      // Assemble tool calls for this turn.
      let toolCalls: ToolCall[] = []
      if (native) {
        toolCalls = [...acc.entries()]
          .sort((a, b) => a[0] - b[0])
          .map(([, v]) => {
            let parsed: Record<string, unknown> = {}
            try {
              parsed = v.args ? JSON.parse(v.args) : {}
            } catch {
              /* leave raw for error reporting */
            }
            return {
              id: v.id ?? randomUUID(),
              name: v.name ?? 'unknown',
              arguments: parsed,
              argumentsRaw: v.args
            }
          })
      } else {
        const call = extractPromptToolCall(assistantText)
        if (call) {
          toolCalls = [{ id: randomUUID(), name: call.name, arguments: call.args }]
        }
      }

      // Persist + emit the assistant message.
      const assistantMsg: ChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: assistantText,
        toolCalls: toolCalls.length ? toolCalls : undefined,
        createdAt: now()
      }
      session.messages.push(assistantMsg)
      session.updatedAt = now()
      emit({ type: 'assistant-message', runId, message: assistantMsg })
      await saveSession(session)

      // No tool calls → the turn is the final answer.
      if (!toolCalls.length) {
        emit({ type: 'run-end', runId, reason: 'done' })
        return
      }

      // Execute each tool call.
      for (const tc of toolCalls) {
        if (signal.aborted) {
          emit({ type: 'run-end', runId, reason: 'aborted' })
          return
        }
        emit({ type: 'tool-start', runId, toolCall: tc })
        const result = await executeToolCall(tc, deps)
        const toolMsg: ChatMessage = {
          id: randomUUID(),
          role: 'tool',
          content: result.content,
          toolCallId: tc.id,
          toolName: tc.name,
          ok: result.ok,
          createdAt: now()
        }
        session.messages.push(toolMsg)
        session.updatedAt = now()
        emit({ type: 'tool-result', runId, result: { ...result, toolCallId: tc.id }, message: toolMsg })
        await saveSession(session)
      }

      step++
    }

    emit({ type: 'run-end', runId, reason: 'max-steps' })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    emit({ type: 'run-end', runId, reason: 'error', error: message })
  }
}

interface ExecResult {
  ok: boolean
  content: string
  display?: string
  error?: string
}

async function executeToolCall(tc: ToolCall, deps: RunDeps): Promise<ExecResult> {
  const { session, settings, emit, requestApproval, signal, runId } = deps
  const tool = getTool(tc.name)
  if (!tool) {
    return { ok: false, content: `Unknown tool "${tc.name}".`, error: 'unknown tool' }
  }

  // Permission resolution.
  const policy = settings.permissions[tc.name] ?? tool.defaultPolicy
  if (policy === 'deny') {
    return { ok: false, content: `Tool "${tc.name}" is denied by policy.`, error: 'denied' }
  }
  if (policy === 'ask') {
    const risk = tool.risk?.(tc.arguments) ?? `Run ${tc.name}`
    const decision = await requestApproval(tc, risk)
    if (decision === 'deny') {
      return { ok: false, content: `User denied "${tc.name}".`, error: 'denied' }
    }
    if (decision === 'always') {
      settings.permissions[tc.name] = 'allow'
      await setPermission(tc.name, 'allow')
    }
  }

  const ctx: ToolContext = {
    workspace: session.workspace,
    signal,
    onOutput: (delta) => emit({ type: 'tool-delta', runId, toolCallId: tc.id, delta })
  }

  try {
    const r = await tool.run(tc.arguments, ctx)
    return { ok: r.ok, content: r.content || (r.error ?? ''), display: r.display, error: r.error }
  } catch (err) {
    const message = err instanceof ToolError || err instanceof Error ? err.message : String(err)
    return { ok: false, content: `Error: ${message}`, error: message }
  }
}
