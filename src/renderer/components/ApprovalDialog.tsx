import type { ApprovalReq } from '../store'
import { useStore } from '../store'

export default function ApprovalDialog({ approval }: { approval: ApprovalReq }): JSX.Element {
  const approve = useStore((s) => s.approve)
  const { requestId, toolCall, risk } = approval

  return (
    <div className="approval">
      <div className="approval-head">
        <span className="approval-badge">approval needed</span>
        <b>{toolCall.name}</b>
      </div>
      <div className="approval-risk">{risk}</div>
      <pre className="approval-args">{JSON.stringify(toolCall.arguments, null, 2)}</pre>
      <div className="approval-actions">
        <button className="btn-deny" onClick={() => void approve(requestId, 'deny')}>
          Deny
        </button>
        <button className="btn-once" onClick={() => void approve(requestId, 'once')}>
          Allow once
        </button>
        <button className="btn-always" onClick={() => void approve(requestId, 'always')}>
          Always allow {toolCall.name}
        </button>
      </div>
    </div>
  )
}
