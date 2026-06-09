import { useEffect, useState } from 'react'
import { useStore } from '../store'

export default function TopBar(): JSX.Element {
  const settings = useStore((s) => s.settings)
  const workspace = useStore((s) => s.workspace)
  const pickWorkspace = useStore((s) => s.pickWorkspace)
  const setModel = useStore((s) => s.setModel)
  const toggleSettings = useStore((s) => s.toggleSettings)
  const [models, setModels] = useState<string[]>([])

  const provider = settings?.provider ?? 'ollama'
  const model = settings ? settings.providers[provider].model : ''

  useEffect(() => {
    let live = true
    window.forge.provider.models(provider).then((m) => {
      if (live) setModels(m)
    })
    return () => {
      live = false
    }
  }, [provider])

  const wsLabel = workspace ? workspace.split(/[\\/]/).filter(Boolean).pop() : 'No workspace'

  return (
    <header className="topbar">
      <button
        className={'ws-btn' + (workspace ? '' : ' warn')}
        onClick={() => void pickWorkspace()}
        title={workspace ?? 'Pick a workspace folder'}
      >
        📁 {wsLabel}
      </button>
      <div className="spacer" />
      <select
        className="model-select"
        value={model}
        onChange={(e) => void setModel(e.target.value)}
      >
        {!models.includes(model) && model && <option value={model}>{model}</option>}
        {models.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>
      <span className="provider-badge">{provider}</span>
      <button className="icon-btn" onClick={() => toggleSettings(true)} title="Settings">
        ⚙
      </button>
    </header>
  )
}
