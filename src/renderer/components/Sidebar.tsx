import { useStore } from '../store'

export default function Sidebar(): JSX.Element {
  const sessions = useStore((s) => s.sessions)
  const currentId = useStore((s) => s.currentId)
  const open = useStore((s) => s.openSession)
  const newSession = useStore((s) => s.newSession)
  const removeSession = useStore((s) => s.removeSession)

  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-mark">⚒</span> Forge
      </div>
      <button className="new-chat" onClick={() => void newSession()}>
        + New chat
      </button>
      <div className="sessions">
        {sessions.map((s) => (
          <div
            key={s.id}
            className={'session' + (s.id === currentId ? ' active' : '')}
            onClick={() => void open(s.id)}
          >
            <div className="session-title">{s.title || 'New chat'}</div>
            <button
              className="session-del"
              title="Delete chat"
              onClick={(e) => {
                e.stopPropagation()
                void removeSession(s.id)
              }}
            >
              ×
            </button>
          </div>
        ))}
      </div>
      <div className="sidebar-foot">Local-first · pluggable providers</div>
    </aside>
  )
}
