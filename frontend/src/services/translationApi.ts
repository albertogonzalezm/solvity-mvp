const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';

export interface TranslationResult {
  fileName: string;
  /** Nombre sugerido para descargar, en el MISMO formato del original. */
  translatedFileName: string;
  /** MIME type del archivo de descarga (fileBase64). */
  mimeType: string;
  /** El archivo traducido, en el formato original, codificado en base64. */
  fileBase64: string;
  /** Texto traducido plano, para mostrarlo en pantalla. */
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

/** Dispara la descarga del archivo traducido, en su formato original, sin pasar por el servidor. */
export function downloadTranslation(result: TranslationResult): void {
  const bytes = base64ToBytes(result.fileBase64);
  const blob = new Blob([bytes], { type: result.mimeType });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = result.translatedFileName;
  link.click();

  URL.revokeObjectURL(url);
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  // Respaldado por un ArrayBuffer explícito (no ArrayBufferLike): es lo que
  // pide el tipo BlobPart, y new Uint8Array(length) no lo garantiza en todas
  // las versiones de TS/lib.dom.
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
