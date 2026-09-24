import { useEffect, useState } from 'react';
import Header from './components/Header';
import ViewTabs, { View } from './components/ViewTabs';
import ConversationTabs from './components/ConversationTabs';
import ChatWindow from './components/ChatWindow';
import ChatInput from './components/ChatInput';
import TranslateView from './components/TranslateView';
import TranscribeView from './components/TranscribeView';
import LiveView from './components/LiveView';
import TasksView from './components/TasksView';
import LegalPage from './components/LegalPage';
import { ResetPasswordPage, VerifyEmailGate, VerifyEmailPage } from './auth/AuthPages';
import OnboardingScreen from './auth/OnboardingScreen';
import PlansView from './components/PlansView';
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
  const { token, user, isLoading } = useAuth();
  const [view, setView] = useState<View>('chat');
  // Sin sesión se ven los planes; 'login'/'register' abre el formulario.
  const [liveActive, setLiveActive] = useState(false);
  // La vista en vivo se monta al visitarla y ya no se desmonta: cambiar de sección no debe cortar la escucha.
  const [liveMounted, setLiveMounted] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register' | null>(null);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Al iniciar sesión: trae la lista de conversaciones vigentes (máx. 5,
  // guardadas 48h). Si no hay ninguna, crea la primera automáticamente.
  useEffect(() => {
    // Con el correo sin confirmar la API responde 403; se espera a que se verifique.
    if (!token || !user?.emailVerified) return;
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
  }, [token, user?.emailVerified]);

  // Cuando cambia la conversación activa, trae sus mensajes.
  useEffect(() => {
    if (!token || !user?.emailVerified || !activeId) return;
    getConversation(activeId, token)
      .then(setMessages)
      .catch(() => setMessages([]));
  }, [token, user?.emailVerified, activeId]);

  // Páginas públicas de texto legal (Nginx ya devuelve index.html para cualquier ruta).
  const path = window.location.pathname.replace(/\/+$/, '');
  if (path === '/terminos') return <LegalPage page="terminos" />;
  if (path === '/privacidad') return <LegalPage page="privacidad" />;

  if (path === '/verificar') return <VerifyEmailPage />;
  if (path === '/restablecer') return <ResetPasswordPage />;

  if (isLoading) {
    return (
      <div className="app-shell" style={centeredStyle}>
        Cargando…
      </div>
    );
  }

  if (!token) {
    if (authMode) {
      return <AuthScreen initialMode={authMode} onBack={() => setAuthMode(null)} />;
    }
    return (
      <div
        className="app-shell"
        style={{
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--color-bg)',
        }}
      >
        <Header onLogin={() => setAuthMode('login')} />
        <PlansView isLoggedIn={false} onStartB2C={() => setAuthMode('register')} />
      </div>
    );
  }

  // Correo sin confirmar: no se puede usar la app hasta abrir el enlace enviado.
  if (user && !user.emailVerified) {
    return <VerifyEmailGate />;
  }

  // Primer ingreso (o cuenta anterior sin perfil): formulario corto antes de usar la app.
  if (user && !user.onboardingCompleted) {
    return <OnboardingScreen />;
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
      listConversations(token)
        .then(setConversations)
        .catch(() => {});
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
        background: 'var(--color-bg)',
      }}
    >
      <Header />
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <ViewTabs
          view={view}
          onChange={(v) => {
            if (v === 'live') setLiveMounted(true);
            setView(v);
          }}
          busyViews={liveActive ? ['live'] : []}
        />
        <main
          style={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          {liveMounted && (
            <div
              style={{
                display: view === 'live' ? 'flex' : 'none',
                flex: 1,
                minHeight: 0,
                flexDirection: 'column',
              }}
            >
              <LiveView token={token} onActiveChange={setLiveActive} />
            </div>
          )}
          {view === 'live' ? null : view === 'chat' ? (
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
                    color: 'var(--color-error)',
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
          ) : view === 'plans' ? (
            <PlansView isLoggedIn onStartB2C={() => setView('chat')} />
          ) : view === 'tasks' ? (
            <TasksView token={token} />
          ) : view === 'translate' ? (
            <TranslateView token={token} />
          ) : (
            <TranscribeView token={token} />
          )}
        </main>
      </div>
    </div>
  );
}

const centeredStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  color: 'var(--color-text-muted)',
} as const;
