import { ChangeEvent, KeyboardEvent, useRef, useState } from 'react';
import { uploadFile, UploadResult } from '../services/filesApi';

const ACCEPTED_EXTENSIONS = '.txt,.csv,.xlsx,.xls,.pdf';

interface Props {
  onSend: (text: string, attachment?: UploadResult) => void;
  disabled: boolean;
  token: string;
}

export default function ChatInput({ onSend, disabled, token }: Props) {
  const [value, setValue] = useState('');
  const [attachment, setAttachment] = useState<UploadResult | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const submit = () => {
    const trimmed = value.trim();
    if ((!trimmed && !attachment) || disabled) return;
    onSend(trimmed, attachment ?? undefined);
    setValue('');
    setAttachment(null);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // permite volver a elegir el mismo archivo después
    if (!file) return;

    setUploadError(null);
    setIsUploading(true);
    try {
      const result = await uploadFile(file, token);
      setAttachment(result);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'No se pudo subir el archivo.');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div
      style={{
        borderTop: '1px solid var(--color-border)',
        background: 'var(--color-bg-panel)',
        padding: 'var(--pad-panel-y) var(--pad-panel-x)',
      }}
    >
      {uploadError && (
        <div style={{ fontSize: 12.5, color: 'var(--color-error)', marginBottom: 8 }}>{uploadError}</div>
      )}

      {attachment && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            fontSize: 12.5,
            background: 'var(--color-bg-elevated)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-md)',
            padding: '6px 10px',
            marginBottom: 8,
            width: 'fit-content',
            maxWidth: '100%', // un nombre de archivo largo no debe desbordar la fila
          }}
        >
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            📎 {attachment.fileName}
          </span>
          {attachment.truncated && (
            <span style={{ color: 'var(--color-text-muted)', flexShrink: 0 }}>
              (recortado por tamaño)
            </span>
          )}
          <button
            onClick={() => setAttachment(null)}
            aria-label="Quitar archivo adjunto"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--color-text-muted)',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            ×
          </button>
        </div>
      )}

      <div style={{ display: 'flex', gap: 'var(--gap-row)' }}>
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_EXTENSIONS}
          onChange={handleFileChange}
          style={{ display: 'none' }}
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          disabled={disabled || isUploading}
          title="Adjuntar documento (.txt, .csv, .xlsx, .pdf)"
          style={{
            flexShrink: 0,
            background: 'var(--color-bg-elevated)',
            border: '1px solid var(--color-border)',
            color: 'var(--color-text)',
            borderRadius: 'var(--radius-md)',
            padding: '0 14px',
            cursor: disabled || isUploading ? 'not-allowed' : 'pointer',
            opacity: disabled || isUploading ? 0.5 : 1,
          }}
        >
          {isUploading ? '…' : '📎'}
        </button>

        <textarea
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Escríbele a tu colega digital… (Enter para enviar, Shift+Enter para nueva línea)"
          rows={1}
          disabled={disabled}
          style={{
            flex: 1,
            minWidth: 0, // sin esto, el textarea no se encoge y empuja el botón de enviar
            resize: 'none',
            background: 'var(--color-bg-elevated)',
            color: 'var(--color-text)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-md)',
            padding: '10px 12px',
            fontFamily: 'var(--font-body)',
            fontSize: 'var(--font-input)',
          }}
        />
        <button
          onClick={submit}
          disabled={disabled || (!value.trim() && !attachment)}
          style={{
            flexShrink: 0,
            background: 'var(--color-accent)',
            color: '#1a1200',
            border: 'none',
            borderRadius: 'var(--radius-md)',
            padding: '0 18px',
            fontWeight: 600,
            fontSize: 14,
            cursor: disabled || (!value.trim() && !attachment) ? 'not-allowed' : 'pointer',
            opacity: disabled || (!value.trim() && !attachment) ? 0.5 : 1,
          }}
        >
          Enviar
        </button>
      </div>
    </div>
  );
}
