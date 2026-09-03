export interface ConversationTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface Conversation {
  id: string;
  title: string;
  messages: ConversationTurn[];
  createdAt: number;
  updatedAt: number;
}

// Metadata ligera para listar conversaciones sin traer todos los mensajes
export type ConversationSummary = Omit<Conversation, 'messages'>;
