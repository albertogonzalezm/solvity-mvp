import { useEffect, useRef } from 'react';
import { ChatMessage } from '../types';
import MessageBubble from './MessageBubble';

export default function ChatWindow({ messages }: { messages: ChatMessage[] }) {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  if (messages.length === 0) {
    return (
      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--color-text-muted)',
          textAlign: 'center',
          padding: 24,
        }}
      >
        <div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, color: 'var(--color-text)' }}>
            ¿En qué te ayudo hoy?
          </div>
          <p style={{ maxWidth: 360, fontSize: 13.5 }}>
            Cuéntale a tu colega digital qué necesitas organizar, priorizar o resolver.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 'var(--pad-page)' }}>
      {messages.map((m) => (
        <MessageBubble key={m.id} message={m} />
      ))}
      <div ref={endRef} />
    </div>
  );
}
