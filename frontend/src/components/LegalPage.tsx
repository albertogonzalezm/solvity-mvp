import { LEGAL_PAGES, LegalPageId } from '../legalContent';

/** Página pública simple (sin sesión) para Términos y Política de datos. */
export default function LegalPage({ page }: { page: LegalPageId }) {
  const { title, paragraphs } = LEGAL_PAGES[page];
  return (
    <div style={{ minHeight: '100%', background: 'var(--color-bg)', padding: 'var(--pad-page)' }}>
      <article style={{ maxWidth: 760, margin: '0 auto', lineHeight: 1.6, fontSize: 15 }}>
        <a href="/" style={{ color: 'var(--color-agent)', fontSize: 13 }}>
          ← Volver a SOLVITY
        </a>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(22px, 4vw, 30px)' }}>{title}</h1>
        {paragraphs.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </article>
    </div>
  );
}
