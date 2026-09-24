import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ChatMessage } from '../types';

export default function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === 'user';

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: isUser ? 'flex-end' : 'flex-start',
        marginBottom: 12,
      }}
    >
      <div style={{ maxWidth: 'var(--bubble-max-width)' }}>
        {!isUser && (
          <div
            style={{
              fontSize: 11,
              color: 'var(--color-agent)',
              marginBottom: 4,
              fontFamily: 'var(--font-display)',
              letterSpacing: '0.02em',
            }}
          >
            SOLVITY
          </div>
        )}
        <div
          style={{
            background: isUser ? 'var(--color-accent)' : 'var(--color-bg-elevated)',
            color: isUser ? '#1a1200' : 'var(--color-text)',
            border: message.error ? '1px solid var(--color-error)' : '1px solid transparent',
            borderRadius: isUser
              ? 'var(--radius-lg) var(--radius-lg) 4px var(--radius-lg)'
              : 'var(--radius-lg) var(--radius-lg) var(--radius-lg) 4px',
            padding: '10px 14px',
            fontSize: 14.5,
            lineHeight: 1.5,
            whiteSpace: isUser ? 'pre-wrap' : 'normal',
            // Sin esto, una URL o un token largo desborda la burbuja en celular.
            overflowWrap: 'anywhere',
            opacity: message.pending ? 0.6 : 1,
          }}
        >
          {isUser ? (
            message.content
          ) : (
            // Sin rehype-raw: el HTML crudo del modelo se ignora (seguridad).
            <div className="markdown">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
