export type View = 'chat' | 'translate' | 'transcribe';

interface Props {
  view: View;
  onChange: (view: View) => void;
}

// Etiquetas cortas a propósito: "Traducir documento" desbordaba la fila
// junto con la pestaña de Chat en pantallas de 360px.
const VIEWS: Array<{ id: View; label: string; title: string }> = [
  { id: 'chat', label: '💬 Chat', title: 'Chatear con el agente' },
  { id: 'translate', label: '🌐 Traducir', title: 'Traducir un documento al español' },
  { id: 'transcribe', label: '🎬 Video', title: 'Transcribir y traducir un video o audio' },
];

export default function ViewTabs({ view, onChange }: Props) {
  return (
    <nav
      style={{
        display: 'flex',
        gap: 6,
        padding: '10px var(--pad-panel-x) 0',
        background: 'var(--color-bg-panel)',
        overflowX: 'auto',
      }}
    >
      {VIEWS.map(({ id, label, title }) => {
        const isActive = id === view;
        return (
          <button
            key={id}
            onClick={() => onChange(id)}
            aria-current={isActive ? 'page' : undefined}
            title={title}
            style={{
              flexShrink: 0,
              whiteSpace: 'nowrap',
              background: isActive ? 'var(--color-bg-elevated)' : 'transparent',
              color: isActive ? 'var(--color-text)' : 'var(--color-text-muted)',
              border: '1px solid',
              borderColor: isActive ? 'var(--color-border)' : 'transparent',
              borderBottom: 'none',
              borderRadius: 'var(--radius-md) var(--radius-md) 0 0',
              padding: '8px 14px',
              fontSize: 13,
              fontWeight: isActive ? 600 : 500,
              cursor: 'pointer',
            }}
          >
            {label}
          </button>
        );
      })}
    </nav>
  );
}
