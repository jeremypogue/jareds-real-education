import { useStore } from '../store'

export default function Notices(): JSX.Element {
  const notices = useStore((s) => s.notices)
  const dismiss = useStore((s) => s.dismissNotice)

  return (
    <div className="notices">
      {notices.map((n) => (
        <div key={n.id} className={'notice ' + n.level} onClick={() => dismiss(n.id)}>
          <span>{n.text}</span>
          <span className="notice-x">×</span>
        </div>
      ))}
    </div>
  )
}
