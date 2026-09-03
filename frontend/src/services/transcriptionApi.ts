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
