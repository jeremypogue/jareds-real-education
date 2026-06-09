import { useState } from 'react'
import { useStore } from '../store'

export default function Composer(): JSX.Element {
  const [text, setText] = useState('')
  const running = useStore((s) => s.running)
  const send = useStore((s) => s.send)
  const abort = useStore((s) => s.abort)
  const workspace = useStore((s) => s.workspace)

  const submit = (): void => {
    if (!text.trim() || running) return
    void send(text)
    setText('')
  }

  return (
    <div className="composer">
      <textarea
        value={text}
        placeholder={
          workspace ? 'Ask Forge to build or change something…  (Enter to send, Shift+Enter for newline)' : 'Pick a workspace folder, then ask Forge…'
        }
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            submit()
          }
        }}
        rows={1}
      />
      {running ? (
        <button className="stop" onClick={() => void abort()}>
          ■ Stop
        </button>
      ) : (
        <button className="send" onClick={submit} disabled={!text.trim()}>
          Send
        </button>
      )}
    </div>
  )
}
