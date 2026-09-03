import { ChangeEvent, useRef, useState } from 'react';
import {
  downloadTranslation,
  translateFile,
  TranslationResult,
} from '../services/translationApi';

const ACCEPTED_EXTENSIONS = '.txt,.csv,.xlsx,.xls,.pdf';

function getExtension(fileName: string): string {
  const parts = fileName.split('.');
  return parts.length > 1 ? parts.pop()!.toLowerCase() : '';
}

interface Props {
  token: string;
}

export default function TranslateView({ token }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<TranslationResult | null>(null);
  const [isTranslating, setIsTranslating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] ?? null;
    e.target.value = ''; // permite volver a elegir el mismo archivo después
    if (!selected) return;

    setFile(selected);
    setResult(null);
    setError(null);
  };

  const handleTranslate = async () => {
    if (!file) return;

    setError(null);
    setIsTranslating(true);
    try {
      setResult(await translateFile(file, token));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo traducir el documento.');
    } finally {
      setIsTranslating(false);
    }
  };

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 'var(--pad-page)' }}>
      <h2 style={{ ...titleStyle, margin: '0 0 6px' }}>Traducir un documento al español</h2>
      <p style={{ ...mutedStyle, margin: '0 0 20px', maxWidth: 520 }}>
        Sube un documento en otro idioma y te devuelvo la traducción. Para .txt, .csv, .xlsx y
        .xls, en el <strong>mismo formato</strong> del original; los PDF se devuelven como .txt
        (no imágenes ni PDFs escaneados).
      </p>

      <div
        style={{
          background: 'var(--color-bg-panel)',
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius-lg)',
          padding: 'var(--pad-panel-y) var(--pad-panel-x)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_EXTENSIONS}
          onChange={handleFileChange}
          style={{ display: 'none' }}
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={isTranslating}
          style={{
            background: 'var(--color-bg-elevated)',
            border: '1px solid var(--color-border)',
            color: 'var(--color-text)',
            borderRadius: 'var(--radius-md)',
            padding: '10px 16px',
            fontSize: 13.5,
            cursor: isTranslating ? 'not-allowed' : 'pointer',
            opacity: isTranslating ? 0.5 : 1,
          }}
        >
          📄 Elegir documento
        </button>

        <span style={{ ...mutedStyle, flex: 1, minWidth: 120, overflowWrap: 'anywhere' }}>
          {file ? file.name : 'Ningún documento seleccionado'}
        </span>

        <button
          onClick={handleTranslate}
          disabled={!file || isTranslating}
          style={{
            background: 'var(--color-accent)',
            color: '#1a1200',
            border: 'none',
            borderRadius: 'var(--radius-md)',
            padding: '10px 20px',
            fontWeight: 600,
            fontSize: 14,
            cursor: !file || isTranslating ? 'not-allowed' : 'pointer',
            opacity: !file || isTranslating ? 0.5 : 1,
          }}
        >
          {isTranslating ? 'Traduciendo…' : 'Traducir'}
        </button>
      </div>

      {isTranslating && (
        <p style={{ ...mutedStyle, marginTop: 12 }}>
          Leyendo y traduciendo el documento. En documentos largos esto puede tardar un par de
          minutos: no cierres la pestaña.
        </p>
      )}

      {error && (
        <p style={{ marginTop: 12, fontSize: 13, color: '#f27a7a', maxWidth: 640 }}>{error}</p>
      )}

      {result && (
        <section style={{ marginTop: 24 }}>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 12,
              marginBottom: 10,
            }}
          >
            <h3
              style={{
                ...titleStyle,
                fontSize: 15,
                margin: 0,
                flex: 1,
                minWidth: 140,
                overflowWrap: 'anywhere',
              }}
            >
              {result.translatedFileName}
            </h3>
            <button
              onClick={() => downloadTranslation(result)}
              style={{
                background: 'var(--color-agent)',
                color: '#0c1f1a',
                border: 'none',
                borderRadius: 'var(--radius-md)',
                padding: '9px 16px',
                fontWeight: 600,
                fontSize: 13.5,
                cursor: 'pointer',
              }}
            >
              ⬇ Descargar
            </button>
          </div>

          <p style={{ ...mutedStyle, margin: '0 0 10px' }}>
            {result.sourceChars.toLocaleString('es-CO')} caracteres traducidos en{' '}
            {result.chunks} {result.chunks === 1 ? 'fragmento' : 'fragmentos'}.
          </p>

          {getExtension(result.translatedFileName) === 'xlsx' ||
          getExtension(result.translatedFileName) === 'xls' ? (
            <p style={{ ...mutedStyle, margin: '0 0 10px' }}>
              Se conservan las hojas, filas y columnas; los colores, fórmulas y estilos del
              archivo original no se conservan.
            </p>
          ) : null}

          <textarea
            readOnly
            value={result.translatedText}
            aria-label="Traducción del documento"
            style={{
              width: '100%',
              minHeight: 320,
              resize: 'vertical',
              background: 'var(--color-bg-elevated)',
              color: 'var(--color-text)',
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius-md)',
              padding: 14,
              fontFamily: 'var(--font-body)',
              fontSize: 'var(--font-input)',
              lineHeight: 1.55,
            }}
          />
        </section>
      )}
    </div>
  );
}

const titleStyle = {
  fontFamily: 'var(--font-display)',
  fontWeight: 700,
  fontSize: 18,
  letterSpacing: '-0.01em',
} as const;

const mutedStyle = {
  fontSize: 13,
  color: 'var(--color-text-muted)',
} as const;
