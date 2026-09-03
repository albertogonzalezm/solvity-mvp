import { useEffect, useState } from 'react';
import Header from './components/Header';
import ViewTabs, { View } from './components/ViewTabs';
import ConversationTabs from './components/ConversationTabs';
import ChatWindow from './components/ChatWindow';
import ChatInput from './components/ChatInput';
import TranslateView from './components/TranslateView';
import TranscribeView from './components/TranscribeView';
import { ChatMessage, ConversationSummary } from './types';
import { UploadResult } from './services/filesApi';
import {
  sendChatMessage,
  listConversations,
  createConversation,
  getConversation,
  deleteConversation,
} from './services/api';
import { useAuth } from './auth/AuthContext';
import AuthScreen from './auth/AuthScreen';

function makeId() {
  return Math.random().toString(36).slice(2);
}

export default function App() {
  const { token, isLoading } = useAuth();
  const [view, setView] = useState<View>('chat');
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Al iniciar sesión: trae la lista de conversaciones vigentes (máx. 5,
  // guardadas 48h). Si no hay ninguna, crea la primera automáticamente.
  useEffect(() => {
    if (!token) return;
    setIsBootstrapping(true);
    listConversations(token)
      .then(async (list) => {
        if (list.length === 0) {
          const created = await createConversation(token);
          setConversations([created]);
          setActiveId(created.id);
          setMessages([]);
        } else {
          setConversations(list);
          setActiveId(list[0].id);
        }
      })
      .catch((err) => setErrorBanner(err instanceof Error ? err.message : 'Error al cargar'))
      .finally(() => setIsBootstrapping(false));
  }, [token]);

  // Cuando cambia la conversación activa, trae sus mensajes.
  useEffect(() => {
    if (!token || !activeId) return;
    getConversation(activeId, token)
      .then(setMessages)
      .catch(() => setMessages([]));
  }, [token, activeId]);

  if (isLoading) {
    return (
      <div className="app-shell" style={centeredStyle}>
        Cargando…
      </div>
    );
  }

  if (!token) {
    return <AuthScreen />;
  }

  const handleSend = async (text: string, attachment?: UploadResult) => {
    if (!activeId) return;

    // El contenido que se muestra en el chat y el que se envía al agente son
    // el mismo: se antepone el texto extraído del documento, delimitado
    // claramente, seguido del mensaje que escribió la persona.
    const content = attachment
      ? `--- Documento adjunto: ${attachment.fileName} ---\n${attachment.extractedText}\n--- Fin del documento ---\n\n${text || '¿Qué puedes decirme sobre este documento?'}`
      : text;

    const userMessage: ChatMessage = { id: makeId(), role: 'user', content };
    const pendingId = makeId();
    const pendingMessage: ChatMessage = {
      id: pendingId,
      role: 'assistant',
      content: 'Pensando…',
      pending: true,
    };

    setMessages((prev) => [...prev, userMessage, pendingMessage]);
    setIsSending(true);

    try {
      const reply = await sendChatMessage(activeId, content, token);
      setMessages((prev) =>
        prev.map((m) => (m.id === pendingId ? { ...m, content: reply, pending: false } : m)),
      );
      // Refresca el título/orden en la barra de pestañas (autotítulo del backend)
      listConversations(token).then(setConversations).catch(() => {});
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error desconocido';
      setMessages((prev) =>
        prev.map((m) =>
          m.id === pendingId ? { ...m, content: message, pending: false, error: true } : m,
        ),
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleCreate = async () => {
    setErrorBanner(null);
    try {
      const created = await createConversation(token);
      setConversations((prev) => [created, ...prev]);
      setActiveId(created.id);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'No se pudo crear la conversación.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteConversation(id, token);
      const remaining = conversations.filter((c) => c.id !== id);
      setConversations(remaining);
      if (activeId === id) {
        setActiveId(remaining[0]?.id ?? null);
        if (remaining.length === 0) setMessages([]);
      }
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'No se pudo borrar la conversación.');
    }
  };

  return (
    <div
      className="app-shell"
      style={{
        display: 'flex',
        flexDirection: 'column',
        maxWidth: 720,
        margin: '0 auto',
        background: 'var(--color-bg)',
      }}
    >
      <Header />
      <ViewTabs view={view} onChange={setView} />
      {view === 'chat' ? (
        <>
          <ConversationTabs
            conversations={conversations}
            activeId={activeId}
            onSelect={setActiveId}
            onCreate={handleCreate}
            onDelete={handleDelete}
            isBusy={isBootstrapping}
          />
          {errorBanner && (
            <div
              style={{
                padding: '8px var(--pad-panel-x)',
                fontSize: 12.5,
                color: '#f27a7a',
              }}
            >
              {errorBanner}
            </div>
          )}
          {isBootstrapping ? (
            <div style={{ ...centeredStyle, flex: 1 }}>Cargando conversaciones…</div>
          ) : (
            <ChatWindow messages={messages} />
          )}
          <ChatInput onSend={handleSend} disabled={isSending || !activeId} token={token} />
        </>
      ) : view === 'translate' ? (
        <TranslateView token={token} />
      ) : (
        <TranscribeView token={token} />
      )}
    </div>
  );
}

const centeredStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: 'var(--color-text-muted)',
} as const;
