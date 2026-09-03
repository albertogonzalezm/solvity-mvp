import { ConversationSummary } from '../types';

interface Props {
  conversations: ConversationSummary[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onDelete: (id: string) => void;
  isBusy: boolean;
}

const MAX_CONVERSATIONS = 5;

export default function ConversationTabs({
  conversations,
  activeId,
  onSelect,
  onCreate,
  onDelete,
  isBusy,
}: Props) {
  const atLimit = conversations.length >= MAX_CONVERSATIONS;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '10px var(--pad-panel-x)',
        borderBottom: '1px solid var(--color-border)',
        background: 'var(--color-bg-panel)',
        overflowX: 'auto',
      }}
    >
      {conversations.map((c) => (
        <div
          key={c.id}
          onClick={() => onSelect(c.id)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            flexShrink: 0,
            cursor: 'pointer',
            padding: '6px 10px',
            borderRadius: 'var(--radius-md)',
            background: c.id === activeId ? 'var(--color-bg-elevated)' : 'transparent',
            border: `1px solid ${c.id === activeId ? 'var(--color-agent)' : 'var(--color-border)'}`,
            fontSize: 12.5,
            maxWidth: 'var(--tab-max-width)',
          }}
          title={c.title}
        >
          <span
            style={{
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              color: c.id === activeId ? 'var(--color-text)' : 'var(--color-text-muted)',
            }}
          >
            {c.title}
          </span>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDelete(c.id);
            }}
            aria-label={`Borrar conversación: ${c.title}`}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--color-text-muted)',
              cursor: 'pointer',
              fontSize: 13,
              lineHeight: 1,
              padding: 0,
            }}
          >
            ×
          </button>
        </div>
      ))}

      <button
        onClick={onCreate}
        disabled={isBusy || atLimit}
        title={atLimit ? `Máximo ${MAX_CONVERSATIONS} conversaciones — borra una para crear otra` : 'Nueva conversación'}
        style={{
          flexShrink: 0,
          background: 'transparent',
          border: '1px dashed var(--color-border)',
          color: atLimit ? 'var(--color-text-muted)' : 'var(--color-agent)',
          borderRadius: 'var(--radius-md)',
          padding: '6px 12px',
          fontSize: 12.5,
          cursor: isBusy || atLimit ? 'not-allowed' : 'pointer',
          opacity: isBusy || atLimit ? 0.5 : 1,
        }}
      >
        + Nueva
      </button>
    </div>
  );
}
