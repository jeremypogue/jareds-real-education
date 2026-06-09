import type { ToolInfo } from '../../../shared/types'
import type { LLMTool } from '../providers/types'
import { fsTools } from './fs'
import { httpTools } from './http'
import { searchTools } from './search'
import { shellTools } from './shell'
import type { ToolDef } from './types'

/**
 * The default tool set. To add your own adjunctive tooling, drop a
 * `ToolDef[]` module here and spread it into this array — it is automatically
 * exposed to the model and the permission system.
 */
const ALL: ToolDef[] = [...fsTools, ...searchTools, ...shellTools, ...httpTools]

const BY_NAME = new Map<string, ToolDef>(ALL.map((t) => [t.name, t]))

export function getTool(name: string): ToolDef | undefined {
  return BY_NAME.get(name)
}

export function allTools(): ToolDef[] {
  return ALL
}

/** Function specs in the OpenAI `tools` format (also accepted by Ollama). */
export function toOpenAITools(): LLMTool[] {
  return ALL.map((t) => ({
    type: 'function',
    function: { name: t.name, description: t.description, parameters: t.parameters }
  }))
}

/** Metadata for the renderer (settings / permission UI). */
export function toolInfos(): ToolInfo[] {
  return ALL.map((t) => ({
    name: t.name,
    description: t.description,
    mutating: t.mutating,
    defaultPolicy: t.defaultPolicy
  }))
}
