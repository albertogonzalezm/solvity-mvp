import { ChangeEvent, useRef, useState } from 'react';
import {
  downloadTranslation,
  transcribeFile,
  TranslationResult,
} from '../services/transcriptionApi';
import SplitLayout from './SplitLayout';

// Formatos que acepta la API de transcripción directamente. OJO: sin .mov
// (el formato por defecto de video en iPhone) — convertirlo a .mp4 antes de
// subirlo. Ver backend/src/transcription/transcription.service.ts.
const ACCEPTED_EXTENSIONS = '.mp3,.mp4,.mpeg,.mpga,.m4a,.wav,.webm';

interface Props {
  token: string;
}

export default function TranscribeView({ token }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<TranslationResult | null>(null);
  const [isTranscribing, setIsTranscribing] = useState(false);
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

  const handleTranscribe = async () => {
    if (!file) return;

    setError(null);
    setIsTranscribing(true);
    try {
      setResult(await transcribeFile(file, token));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo transcribir el video.');
    } finally {
      setIsTranscribing(false);
    }
  };

  return (
    <SplitLayout
      preview={result?.translatedText ?? null}
      previewName={result?.translatedFileName}
      isBusy={isTranscribing}
    >
      <h2 style={{ ...titleStyle, margin: '0 0 6px' }}>Transcribir y traducir un video</h2>
      <p style={{ ...mutedStyle, margin: '0 0 8px', maxWidth: 520 }}>
        Sube un video o audio y te devuelvo un <code>.txt</code> con lo que se dice, transcrito y
        traducido al español. Acepta .mp3, .mp4, .mpeg, .mpga, .m4a, .wav y .webm — hasta 24MB.
      </p>
      <p style={{ ...mutedStyle, margin: '0 0 20px', maxWidth: 520 }}>
        <strong>.mov no está soportado</strong> (el formato por defecto de video en iPhone):
        conviértelo a .mp4 antes de subirlo.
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
          disabled={isTranscribing}
          style={{
            background: 'var(--color-bg-elevated)',
            border: '1px solid var(--color-border)',
            color: 'var(--color-text)',
            borderRadius: 'var(--radius-md)',
            padding: '10px 16px',
            fontSize: 13.5,
            cursor: isTranscribing ? 'not-allowed' : 'pointer',
            opacity: isTranscribing ? 0.5 : 1,
          }}
        >
          🎬 Elegir video o audio
        </button>

        <span style={{ ...mutedStyle, flex: 1, minWidth: 120, overflowWrap: 'anywhere' }}>
          {file ? file.name : 'Ningún archivo seleccionado'}
        </span>

        <button
          onClick={handleTranscribe}
          disabled={!file || isTranscribing}
          style={{
            background: 'var(--color-accent)',
            color: '#1a1200',
            border: 'none',
            borderRadius: 'var(--radius-md)',
            padding: '10px 20px',
            fontWeight: 600,
            fontSize: 14,
            cursor: !file || isTranscribing ? 'not-allowed' : 'pointer',
            opacity: !file || isTranscribing ? 0.5 : 1,
          }}
        >
          {isTranscribing ? 'Transcribiendo…' : 'Transcribir'}
        </button>
      </div>

      {isTranscribing && (
        <p style={{ ...mutedStyle, marginTop: 12 }}>
          Transcribiendo el audio y traduciéndolo. En videos largos esto puede tardar varios
          minutos: no cierres la pestaña.
        </p>
      )}

      {error && (
        <p style={{ marginTop: 12, fontSize: 13, color: 'var(--color-error)', maxWidth: 640 }}>{error}</p>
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
                color: '#ffffff',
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

          <p style={{ ...mutedStyle, margin: 0 }}>
            {result.sourceChars.toLocaleString('es-CO')} caracteres transcritos, traducidos en{' '}
            {result.chunks} {result.chunks === 1 ? 'fragmento' : 'fragmentos'}.
          </p>
        </section>
      )}
    </SplitLayout>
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
