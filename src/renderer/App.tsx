import Chat from './components/Chat'
import Composer from './components/Composer'
import Notices from './components/Notices'
import SettingsPanel from './components/SettingsPanel'
import Sidebar from './components/Sidebar'
import TopBar from './components/TopBar'
import { useStore } from './store'

export default function App(): JSX.Element {
  const ready = useStore((s) => s.ready)
  const settingsOpen = useStore((s) => s.settingsOpen)

  if (!ready) {
    return (
      <div className="boot">
        <div className="boot-logo">⚒</div>
        <div>Starting Forge…</div>
      </div>
    )
  }

  return (
    <div className="app">
      <Sidebar />
      <div className="main">
        <TopBar />
        <Chat />
        <Composer />
      </div>
      {settingsOpen && <SettingsPanel />}
      <Notices />
    </div>
  )
}
