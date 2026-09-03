export type Role = 'user' | 'assistant';

export interface ChatMessage {
  id: string;
  role: Role;
  content: string;
  pending?: boolean; // true mientras se espera la respuesta del agente
  error?: boolean; // true si esta respuesta representa un fallo de la API
}

export interface ConversationSummary {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
}
