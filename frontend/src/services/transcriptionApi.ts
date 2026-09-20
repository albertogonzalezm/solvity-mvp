// El backend devuelve exactamente la misma forma que /api/translate (mismo
// TranslationResult), así que se reutiliza el tipo y downloadTranslation en
// vez de duplicarlos.
import { TranslationResult } from './translationApi';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';

export type { TranslationResult };
export { downloadTranslation } from './translationApi';

export async function transcribeFile(file: File, token: string): Promise<TranslationResult> {
  const formData = new FormData();
  formData.append('file', file);

  const res = await fetch(`${API_URL}/transcribe`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }, // sin Content-Type: el navegador arma el boundary del multipart
    body: formData,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}) as { message?: string | string[] });
    const message = Array.isArray(body?.message) ? body.message.join(' ') : body?.message;
    throw new Error(message || `No se pudo transcribir el video (HTTP ${res.status})`);
  }

  return res.json() as Promise<TranslationResult>;
}

export interface LiveSession {
  /** Token efímero para conectarse directo a OpenAI por WebRTC. */
  clientSecret: string;
  /** Duración máxima recomendada de la sesión; el cliente la corta al cumplirse. */
  maxMinutes: number;
}

/** Pide al backend un token para traducir en vivo (cobra cupo y protege la API key). */
export async function createLiveSession(token: string): Promise<LiveSession> {
  const res = await fetch(`${API_URL}/transcribe/live/session`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}) as { message?: string | string[] });
    const message = Array.isArray(body?.message) ? body.message.join(' ') : body?.message;
    throw new Error(message || `No se pudo iniciar la traducción en vivo (HTTP ${res.status})`);
  }

  return res.json() as Promise<LiveSession>;
}
