import { useState } from 'react'
import type { PermissionPolicy, ProviderConfig, ProviderId } from '../../shared/types'
import { useStore } from '../store'

const PROVIDERS: ProviderId[] = ['ollama', 'openai', 'anthropic']
const POLICIES: PermissionPolicy[] = ['ask', 'allow', 'deny']

export default function SettingsPanel(): JSX.Element {
  const settings = useStore((s) => s.settings)!
  const tools = useStore((s) => s.tools)
  const save = useStore((s) => s.saveSettings)
  const close = (): void => useStore.getState().toggleSettings(false)
  const [test, setTest] = useState<string>('')

  const provider = settings.provider
  const pc = settings.providers[provider]

  const updateProvider = (patch: Partial<ProviderConfig>): void => {
    void save({ providers: { [provider]: { ...pc, ...patch } } as any })
  }

  const runTest = async (): Promise<void> => {
    setTest('Testing…')
    const r = await window.forge.provider.test(provider)
    if (r.ok) {
      setTest(
        `OK${r.version ? ' · v' + r.version : ''} · ${r.models?.length ?? 0} models` +
          (r.error ? ` · ${r.error}` : '')
      )
    } else {
      setTest('Failed: ' + (r.error ?? 'unknown error'))
    }
  }

  return (
    <div className="overlay" onClick={close}>
      <div className="settings" onClick={(e) => e.stopPropagation()}>
        <div className="settings-head">
          <h2>Settings</h2>
          <button className="icon-btn" onClick={close}>
            ×
          </button>
        </div>

        <section>
          <h3>Provider</h3>
          <div className="row">
            <label>Active provider</label>
            <select value={provider} onChange={(e) => void save({ provider: e.target.value as ProviderId })}>
              {PROVIDERS.map((p) => (
                <option key={p} value={p}>
                  {settings.providers[p].label}
                </option>
              ))}
            </select>
          </div>
          <div className="row">
            <label>Base URL</label>
            <input value={pc.baseUrl} onChange={(e) => updateProvider({ baseUrl: e.target.value })} />
          </div>
          {provider !== 'ollama' && (
            <div className="row">
              <label>API key</label>
              <input
                type="password"
                value={pc.apiKey ?? ''}
                placeholder="stored locally in settings.json"
                onChange={(e) => updateProvider({ apiKey: e.target.value })}
              />
            </div>
          )}
          <div className="row">
            <label>Model</label>
            <input value={pc.model} onChange={(e) => updateProvider({ model: e.target.value })} />
          </div>
          <div className="row">
            <button className="btn" onClick={() => void runTest()}>
              Test connection
            </button>
            <span className="test-result">{test}</span>
          </div>
        </section>

        <section>
          <h3>Agent</h3>
          <div className="row">
            <label>Max steps / turn</label>
            <input
              type="number"
              min={1}
              max={100}
              value={settings.maxSteps}
              onChange={(e) => void save({ maxSteps: Math.max(1, Number(e.target.value) || 1) })}
            />
          </div>
          <div className="row">
            <label>Force prompt-based tools</label>
            <input
              type="checkbox"
              checked={settings.forcePromptTools}
              onChange={(e) => void save({ forcePromptTools: e.target.checked })}
            />
            <span className="hint">Use the JSON tool protocol even if the model claims native tools.</span>
          </div>
          <div className="row col">
            <label>Extra system instructions</label>
            <textarea
              rows={3}
              value={settings.systemPromptExtra}
              placeholder="Appended to the system prompt for every run…"
              onChange={(e) => void save({ systemPromptExtra: e.target.value })}
            />
          </div>
        </section>

        <section>
          <h3>Tool permissions</h3>
          <p className="hint">
            “ask” prompts you each time · “allow” runs silently · “deny” blocks the tool.
          </p>
          <div className="perm-table">
            {tools.map((t) => {
              const value = settings.permissions[t.name] ?? t.defaultPolicy
              return (
                <div className="perm-row" key={t.name}>
                  <div className="perm-name">
                    {t.name}
                    {t.mutating && <span className="perm-mut">mutating</span>}
                  </div>
                  <div className="perm-desc">{t.description}</div>
                  <select
                    value={value}
                    onChange={(e) =>
                      void save({ permissions: { [t.name]: e.target.value as PermissionPolicy } })
                    }
                  >
                    {POLICIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              )
            })}
          </div>
        </section>

        <div className="settings-foot">
          Settings are saved to <code>settings.json</code> in the app data folder.
        </div>
      </div>
    </div>
  )
}
