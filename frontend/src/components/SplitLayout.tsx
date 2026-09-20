import { ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** Texto traducido; null mientras no haya resultado. */
  preview: string | null;
  previewName?: string;
  isBusy: boolean;
}

/**
 * Mitad izquierda: los controles y el resultado descargable. Mitad derecha:
 * vista previa del contenido traducido. En pantalla angosta las mitades se
 * apilan (flex-wrap) en vez de aplastarse.
 */
export default function SplitLayout({ children, preview, previewName, isBusy }: Props) {
  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 'var(--pad-page)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'flex-start' }}>
        <div style={{ flex: '1 1 340px', minWidth: 0 }}>{children}</div>

        <aside
          style={{
            flex: '1 1 340px',
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
            background: 'var(--color-bg-panel)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-lg)',
            height: 'min(70vh, 720px)',
            minHeight: 280,
          }}
        >
          <div
            style={{
              padding: '10px 16px',
              borderBottom: '1px solid var(--color-border)',
              fontSize: 12.5,
              fontWeight: 600,
              color: 'var(--color-text-muted)',
              overflowWrap: 'anywhere',
            }}
          >
            Vista previa{previewName ? ` · ${previewName}` : ''}
          </div>
          <div style={{ flex: 1, overflowY: 'auto', padding: 16 }}>
            {preview ? (
              <pre
                style={{
                  margin: 0,
                  whiteSpace: 'pre-wrap',
                  overflowWrap: 'anywhere',
                  fontFamily: 'var(--font-body)',
                  fontSize: 14,
                  lineHeight: 1.55,
                }}
              >
                {preview}
              </pre>
            ) : (
              <p style={{ margin: 0, fontSize: 13.5, color: 'var(--color-text-muted)' }}>
                {isBusy
                  ? 'Procesando… aquí aparecerá el contenido traducido.'
                  : 'Aquí verás el contenido traducido cuando termine.'}
              </p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
