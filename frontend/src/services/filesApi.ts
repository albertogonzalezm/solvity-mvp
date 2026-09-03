const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';

export interface UploadResult {
  fileName: string;
  extractedText: string;
  truncated: boolean;
  downloadUrl: string;
}

export async function uploadFile(file: File, token: string): Promise<UploadResult> {
  const formData = new FormData();
  formData.append('file', file);

  const res = await fetch(`${API_URL}/files/upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` }, // sin Content-Type: el navegador arma el boundary del multipart
    body: formData,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}) as { message?: string | string[] });
    const message = Array.isArray(body?.message) ? body.message.join(' ') : body?.message;
    throw new Error(message || `No se pudo subir el archivo (HTTP ${res.status})`);
  }

  return res.json() as Promise<UploadResult>;
}
