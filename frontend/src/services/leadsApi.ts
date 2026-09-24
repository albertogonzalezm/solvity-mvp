const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';

export interface B2bLeadInput {
  company: string;
  employees: string;
  process: string;
  name: string;
  email: string;
  whatsapp: string;
}

export async function submitB2bLead(input: B2bLeadInput): Promise<void> {
  const res = await fetch(`${API_URL}/leads/b2b`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}) as { message?: string | string[] });
    const message = Array.isArray(body?.message) ? body.message.join(' ') : body?.message;
    throw new Error(message || `No se pudo enviar (HTTP ${res.status})`);
  }
}
