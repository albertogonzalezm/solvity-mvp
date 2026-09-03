import { ChatMessage, ConversationSummary } from '../types';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';

interface ServerTurn {
  role: 'user' | 'assistant';
  content: string;
}

interface ServerConversation {
  id: string;
  title: string;
  messages: ServerTurn[];
  createdAt: number;
  updatedAt: number;
}

function authHeaders(token: string) {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => ({}) as { message?: string | string[] });
    const message = Array.isArray(body?.message) ? body.message.join(' ') : body?.message;
    throw new Error(message || `Error del servidor (HTTP ${res.status})`);
  }
  return res.json() as Promise<T>;
}

/** Envía el mensaje nuevo dentro de una conversación existente. */
export async function sendChatMessage(
  conversationId: string,
  content: string,
  token: string,
): Promise<string> {
  const res = await fetch(`${API_URL}/chat`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ conversationId, content }),
  });
  const data = await handleJson<{ reply: string }>(res);
  return data.reply;
}

/** Lista hasta 5 conversaciones vigentes (no expiradas), más reciente primero. */
export async function listConversations(token: string): Promise<ConversationSummary[]> {
  const res = await fetch(`${API_URL}/conversations`, { headers: authHeaders(token) });
  const data = await handleJson<{ conversations: ConversationSummary[] }>(res);
  return data.conversations;
}

/** Trae los mensajes completos de una conversación. */
export async function getConversation(
  conversationId: string,
  token: string,
): Promise<ChatMessage[]> {
  const res = await fetch(`${API_URL}/conversations/${conversationId}`, {
    headers: authHeaders(token),
  });
  const data = await handleJson<ServerConversation>(res);
  return data.messages.map((m, i) => ({ id: `${conversationId}-${i}`, role: m.role, content: m.content }));
}

/** Crea una conversación nueva. Falla con mensaje claro si ya hay 5. */
export async function createConversation(token: string): Promise<ConversationSummary> {
  const res = await fetch(`${API_URL}/conversations`, {
    method: 'POST',
    headers: authHeaders(token),
  });
  return handleJson<ConversationSummary>(res);
}

/** Borra una conversación específica. */
export async function deleteConversation(conversationId: string, token: string): Promise<void> {
  const res = await fetch(`${API_URL}/conversations/${conversationId}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  if (!res.ok) {
    throw new Error(`No se pudo borrar la conversación (HTTP ${res.status})`);
  }
}
