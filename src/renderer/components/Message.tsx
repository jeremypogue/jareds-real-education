import ReactMarkdown from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import remarkGfm from 'remark-gfm'
import type { ChatMessage } from '../../shared/types'
import ToolCallCard from './ToolCallCard'

export default function Message({ message }: { message: ChatMessage }): JSX.Element {
  if (message.role === 'user') {
    return (
      <div className="msg user">
        <div className="bubble">{message.content}</div>
      </div>
    )
  }

  // assistant
  const hasText = !!message.content?.trim()
  return (
    <div className="msg assistant">
      <div className="role-tag">Forge</div>
      {hasText && (
        <div className="md">
          <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
            {message.content}
          </ReactMarkdown>
        </div>
      )}
      {message.toolCalls?.map((tc) => (
        <ToolCallCard key={tc.id} toolCall={tc} />
      ))}
      {message.pending && <span className="cursor">▍</span>}
    </div>
  )
}
