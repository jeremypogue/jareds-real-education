import { useEffect, useRef } from 'react'
import { useStore } from '../store'
import ApprovalDialog from './ApprovalDialog'
import Message from './Message'

export default function Chat(): JSX.Element {
  const messages = useStore((s) => s.messages)
  const approvals = useStore((s) => s.approvals)
  const running = useStore((s) => s.running)
  const workspace = useStore((s) => s.workspace)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: 'smooth' })
  }, [messages, approvals, running])

  // Tool results render inside their tool-call cards, so hide standalone tool msgs.
  const visible = messages.filter((m) => m.role !== 'tool')

  return (
    <div className="chat" ref={ref}>
      {visible.length === 0 && (
        <div className="empty">
          <div className="empty-logo">⚒</div>
          <h1>Forge</h1>
          <p>
            A local-first coding agent.{' '}
            {workspace
              ? 'Ask it to inspect, build, or change code in your workspace.'
              : 'Pick a workspace folder (top-left 📁) to begin.'}
          </p>
          <ul className="empty-hints">
            <li>“List the files here and summarize the project.”</li>
            <li>“Create a Python script that renames invoices by date.”</li>
            <li>“Find every TODO and fix the easy ones.”</li>
          </ul>
        </div>
      )}
      {visible.map((m) => (
        <Message key={m.id} message={m} />
      ))}
      {running && approvals.length === 0 && <div className="thinking">working…</div>}
      {approvals.map((a) => (
        <ApprovalDialog key={a.requestId} approval={a} />
      ))}
    </div>
  )
}
