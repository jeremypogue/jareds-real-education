import { useState } from 'react'
import type { ToolCall } from '../../shared/types'
import { useStore } from '../store'

export default function ToolCallCard({ toolCall }: { toolCall: ToolCall }): JSX.Element {
  const [open, setOpen] = useState(false)
  const result = useStore((s) =>
    s.messages.find((m) => m.role === 'tool' && m.toolCallId === toolCall.id)
  )
  const live = useStore((s) => s.liveOutputs[toolCall.id])

  const status: 'ok' | 'err' | 'run' | 'pending' = result
    ? result.ok
      ? 'ok'
      : 'err'
    : live !== undefined
      ? 'run'
      : 'pending'

  const icon =
    status === 'ok' ? '✓' : status === 'err' ? '✕' : status === 'run' ? '◐' : '•'

  const argStr = JSON.stringify(toolCall.arguments)
  const argPreview = argStr.length > 90 ? argStr.slice(0, 90) + '…' : argStr

  return (
    <div className={'tool-card ' + status}>
      <div className="tool-head" onClick={() => setOpen((o) => !o)}>
        <span className={'tool-icon ' + status}>{icon}</span>
        <span className="tool-name">{toolCall.name}</span>
        <span className="tool-arg">{argPreview}</span>
        <span className="tool-toggle">{open ? '▾' : '▸'}</span>
      </div>
      {open && (
        <div className="tool-body">
          <div className="tool-section-label">arguments</div>
          <pre className="tool-args">{JSON.stringify(toolCall.arguments, null, 2)}</pre>
          {(live !== undefined || result) && <div className="tool-section-label">output</div>}
          {live !== undefined && !result && <pre className="tool-output">{live || '…'}</pre>}
          {result && <pre className="tool-output">{result.content}</pre>}
        </div>
      )}
    </div>
  )
}
