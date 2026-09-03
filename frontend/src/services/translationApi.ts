const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';

export interface TranslationResult {
  fileName: string;
  translatedFileName: string;
  translatedText: string;
  sourceChars: number;
  chunks: number;
}

export async function translateFile(file: File, token: string): Promise<TranslationResult> {
  const formData = new FormData();
  formData.append('file', file);

  const res = await fetch(`${API_URL}/translate`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }, // sin Content-Type: el navegador arma el boundary del multipart
    body: formData,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}) as { message?: string | string[] });
    const message = Array.isArray(body?.message) ? body.message.join(' ') : body?.message;
    throw new Error(message || `No se pudo traducir el documento (HTTP ${res.status})`);
  }

  return res.json() as Promise<TranslationResult>;
}

/** Dispara la descarga del .txt traducido sin pasar por el servidor. */
export function downloadTranslation(result: TranslationResult): void {
  const blob = new Blob([result.translatedText], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = result.translatedFileName;
  link.click();

  URL.revokeObjectURL(url);
}
