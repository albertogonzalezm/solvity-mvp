import { useCallback, useEffect, useRef, useState } from 'react';
import { createLiveSession } from '../services/transcriptionApi';

const TRANSLATION_CALLS_URL = 'https://api.openai.com/v1/realtime/translations/calls';
/** Si pasa este tiempo sin texto nuevo, lo siguiente que se oiga abre un párrafo nuevo. */
const PARAGRAPH_GAP_MS = 1800;

interface Block {
  id: number;
  original: string;
  translated: string;
}

interface Props {
  token: string;
  /** Avisa a App si está escuchando, para marcarlo en la barra lateral. */
  onActiveChange: (active: boolean) => void;
}

export default function LiveView({ token, onActiveChange }: Props) {
  const [isListening, setIsListening] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [error, setError] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const maxTimerRef = useRef<number | null>(null);
  const lastDeltaAtRef = useRef(0);
  const nextIdRef = useRef(1);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [blocks]);

  // Los textos llegan como fragmentos que se van sumando (deltas). Tras una
  // pausa larga sin texto, el siguiente fragmento abre un bloque nuevo.
  const appendDelta = useCallback((field: 'original' | 'translated', delta: string) => {
    const now = performance.now();
    const startNew = now - lastDeltaAtRef.current > PARAGRAPH_GAP_MS;
    lastDeltaAtRef.current = now;
    setBlocks((prev) => {
      if (startNew || prev.length === 0) {
        return [...prev, { id: nextIdRef.current++, original: '', translated: '', [field]: delta }];
      }
      const last = prev[prev.length - 1];
      return [...prev.slice(0, -1), { ...last, [field]: last[field] + delta }];
    });
  }, []);

  const stop = useCallback(() => {
    if (maxTimerRef.current !== null) window.clearTimeout(maxTimerRef.current);
    maxTimerRef.current = null;
    pcRef.current?.close();
    pcRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setIsListening(false);
    onActiveChange(false);
  }, [onActiveChange]);

  // Si la vista se desmonta (cierre de sesión), se corta la captura.
  useEffect(() => stop, [stop]);

  const start = async () => {
    setError(null);
    // Chrome solo expone la captura de pantalla/audio en páginas seguras (HTTPS o
    // localhost). Por HTTP con una IP, navigator.mediaDevices ni siquiera existe.
    if (!window.isSecureContext) {
      setError(
        'La captura de audio solo funciona en páginas seguras (HTTPS). Esta página se abrió por ' +
          'HTTP; hace falta un dominio con certificado, o abrirla desde localhost.',
      );
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia || typeof RTCPeerConnection === 'undefined') {
      setError(
        'Tu navegador no permite capturar audio del sistema. Usa Chrome o Edge en escritorio.',
      );
      return;
    }

    setIsConnecting(true);
    try {
      // El navegador exige pedir también video; se descarta enseguida.
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      const audioTracks = display.getAudioTracks();
      if (audioTracks.length === 0) {
        display.getTracks().forEach((t) => t.stop());
        setError(
          'No se compartió audio. Al elegir qué compartir, activa "Compartir audio de la pestaña" ' +
            '(o "del sistema" en Windows).',
        );
        return;
      }
      display.getVideoTracks().forEach((t) => t.stop());
      const audioStream = new MediaStream(audioTracks);
      streamRef.current = audioStream;
      // Si la persona pulsa "Dejar de compartir" en el navegador.
      audioTracks[0].addEventListener('ended', stop);

      const session = await createLiveSession(token);

      // El audio va directo del navegador a OpenAI (WebRTC): no pasa por nuestro
      // servidor, que solo entrega el token efímero. No se reproduce el audio
      // traducido que devuelve OpenAI; solo se usan los textos.
      const pc = new RTCPeerConnection();
      pcRef.current = pc;
      pc.addTrack(audioTracks[0], audioStream);

      const events = pc.createDataChannel('oai-events');
      events.onmessage = ({ data }) => {
        const event = JSON.parse(data as string) as { type: string; delta?: string };
        if (event.type === 'session.input_transcript.delta' && event.delta) {
          appendDelta('original', event.delta);
        } else if (event.type === 'session.output_transcript.delta' && event.delta) {
          appendDelta('translated', event.delta);
        }
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
          setError('Se perdió la conexión con el servicio de traducción.');
          stop();
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      const sdpResponse = await fetch(TRANSLATION_CALLS_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.clientSecret}`,
          'Content-Type': 'application/sdp',
        },
        body: offer.sdp,
      });
      if (!sdpResponse.ok) throw new Error(`No se pudo conectar (HTTP ${sdpResponse.status}).`);
      await pc.setRemoteDescription({ type: 'answer', sdp: await sdpResponse.text() });

      // El gasto de OpenAI es por minuto de audio: se corta al llegar al máximo.
      maxTimerRef.current = window.setTimeout(() => {
        setError(`Se detuvo tras ${session.maxMinutes} minutos. Pulsa Iniciar para continuar.`);
        stop();
      }, session.maxMinutes * 60_000);

      lastDeltaAtRef.current = 0;
      setIsListening(true);
      onActiveChange(true);
    } catch (err) {
      stop();
      // NotAllowedError = canceló el selector; no es un fallo real.
      if (err instanceof DOMException && err.name === 'NotAllowedError') return;
      setError(err instanceof Error ? err.message : 'No se pudo iniciar la captura.');
    } finally {
      setIsConnecting(false);
    }
  };

  const download = () => {
    const text = blocks.map((b) => `${b.original.trim()}\n→ ${b.translated.trim()}`).join('\n\n');
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'traduccion-en-vivo.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      style={{
        flex: 1,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        padding: 'var(--pad-page)',
        gap: 14,
      }}
    >
      <div>
        <h2
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: 18,
            margin: '0 0 6px',
          }}
        >
          Traducción en vivo
        </h2>
        <p style={{ ...muted, margin: 0, maxWidth: 680 }}>
          Escucha el audio de otra pestaña o ventana (una reunión, un video, una transmisión) y lo
          transcribe y traduce al español mientras suena. Al iniciar, el navegador te pedirá elegir
          qué compartir y debes activar <strong>compartir audio</strong>. Puedes cambiar de sección
          o de pestaña: sigue escuchando mientras esta página esté abierta.
        </p>
      </div>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: 10,
        }}
      >
        {isListening ? (
          <button
            onClick={stop}
            style={{ ...btn, background: 'var(--color-error)', color: '#fff' }}
          >
            ■ Detener
          </button>
        ) : (
          <button
            onClick={start}
            style={{
              ...btn,
              background: 'var(--color-accent)',
              color: '#1a1200',
            }}
          >
            ● Iniciar escucha
          </button>
        )}
        <button
          onClick={download}
          disabled={blocks.length === 0}
          style={{ ...btn, ...ghost, opacity: blocks.length === 0 ? 0.5 : 1 }}
        >
          ⬇ Descargar .txt
        </button>
        <button
          onClick={() => setBlocks([])}
          disabled={blocks.length === 0}
          style={{ ...btn, ...ghost, opacity: blocks.length === 0 ? 0.5 : 1 }}
        >
          Limpiar
        </button>
        {isListening && (
          <span style={{ ...muted, color: 'var(--color-error)', fontWeight: 600 }}>
            ● Escuchando
          </span>
        )}
      </div>

      {error && <p style={{ margin: 0, fontSize: 13, color: 'var(--color-error)' }}>{error}</p>}

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 14,
          flex: 1,
          minHeight: 0,
        }}
      >
        <Pane
          title="Transcripción (idioma original)"
          lines={blocks}
          field="original"
          bottomRef={undefined}
        />
        <Pane
          title="Traducción al español"
          lines={blocks}
          field="translated"
          bottomRef={bottomRef}
        />
      </div>
    </div>
  );
}

function Pane({
  title,
  lines,
  field,
  bottomRef,
}: {
  title: string;
  lines: Block[];
  field: 'original' | 'translated';
  bottomRef: React.RefObject<HTMLDivElement> | undefined;
}) {
  return (
    <section
      style={{
        flex: '1 1 320px',
        minWidth: 0,
        minHeight: 240,
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--color-bg-panel)',
        border: '1px solid var(--color-border)',
        borderRadius: 'var(--radius-lg)',
      }}
    >
      <div
        style={{
          padding: '10px 16px',
          borderBottom: '1px solid var(--color-border)',
          fontSize: 12.5,
          fontWeight: 600,
          color: 'var(--color-text-muted)',
        }}
      >
        {title}
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: 16 }}>
        {lines.length === 0 ? (
          <p style={{ ...muted, margin: 0 }}>Aquí aparecerá lo que se escuche.</p>
        ) : (
          lines.map((l) => (
            <p
              key={l.id}
              style={{
                margin: '0 0 10px',
                fontSize: 14.5,
                lineHeight: 1.5,
                overflowWrap: 'anywhere',
              }}
            >
              {l[field]}
            </p>
          ))
        )}
        <div ref={bottomRef} />
      </div>
    </section>
  );
}

const muted = { fontSize: 13, color: 'var(--color-text-muted)' } as const;
const btn = {
  border: 'none',
  borderRadius: 'var(--radius-md)',
  padding: '10px 18px',
  fontWeight: 600,
  fontSize: 14,
  cursor: 'pointer',
} as const;
const ghost = {
  background: 'var(--color-bg-elevated)',
  color: 'var(--color-text)',
  border: '1px solid var(--color-border)',
  fontWeight: 500,
} as const;
