import { app } from 'electron'
import { promises as fs } from 'fs'
import path from 'path'
import type { ProviderId, Settings } from '../../shared/types'

/**
 * Resolve the default Ollama base URL. We discovered on this machine that
 * Ollama binds to the LAN IP from OLLAMA_HOST rather than loopback, so we
 * honour that env var first and only fall back to localhost.
 */
function defaultOllamaBaseUrl(): string {
  const host = process.env.OLLAMA_HOST?.trim()
  if (host) {
    if (/^https?:\/\//i.test(host)) return host.replace(/\/+$/, '')
    return `http://${host}`
  }
  return 'http://127.0.0.1:11434'
}

export function defaultSettings(): Settings {
  return {
    provider: 'ollama',
    providers: {
      ollama: {
        id: 'ollama',
        label: 'Ollama (local)',
        baseUrl: defaultOllamaBaseUrl(),
        model: 'gemini-3-flash-preview:latest'
      },
      openai: {
        id: 'openai',
        label: 'OpenAI',
        baseUrl: 'https://api.openai.com/v1',
        apiKey: '',
        model: 'gpt-4o'
      },
      anthropic: {
        id: 'anthropic',
        label: 'Anthropic (Claude)',
        baseUrl: 'https://api.anthropic.com',
        apiKey: '',
        model: 'claude-sonnet-4-6'
      }
    },
    workspace: null,
    permissions: {},
    maxSteps: 30,
    systemPromptExtra: '',
    forcePromptTools: false
  }
}

let cached: Settings | null = null

function settingsPath(): string {
  return path.join(app.getPath('userData'), 'settings.json')
}

function mergeSettings(base: Settings, patch: Partial<Settings>): Settings {
  const providers = { ...base.providers }
  if (patch.providers) {
    for (const key of Object.keys(patch.providers) as ProviderId[]) {
      const p = patch.providers[key]
      if (p) providers[key] = { ...providers[key], ...p }
    }
  }
  return {
    ...base,
    ...patch,
    providers,
    permissions: { ...base.permissions, ...(patch.permissions ?? {}) }
  }
}

export async function loadSettings(): Promise<Settings> {
  if (cached) return cached
  try {
    const raw = await fs.readFile(settingsPath(), 'utf8')
    cached = mergeSettings(defaultSettings(), JSON.parse(raw))
  } catch {
    cached = defaultSettings()
  }
  return cached
}

export async function updateSettings(patch: Partial<Settings>): Promise<Settings> {
  const current = await loadSettings()
  const next = mergeSettings(current, patch)
  cached = next
  try {
    await fs.mkdir(path.dirname(settingsPath()), { recursive: true })
    await fs.writeFile(settingsPath(), JSON.stringify(next, null, 2), 'utf8')
  } catch (err) {
    console.error('Failed to persist settings:', err)
  }
  return next
}

/** Persist a single permission decision (used by "always allow"). */
export async function setPermission(
  tool: string,
  policy: Settings['permissions'][string]
): Promise<void> {
  await updateSettings({ permissions: { [tool]: policy } })
}
