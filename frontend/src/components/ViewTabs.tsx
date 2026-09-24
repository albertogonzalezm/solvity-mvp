import { useState } from 'react';

export type View = 'chat' | 'tasks' | 'translate' | 'transcribe' | 'live' | 'plans';

interface Props {
  view: View;
  /** Vistas con algo corriendo en segundo plano (se marcan con un punto rojo). */
  busyViews?: View[];
  onChange: (view: View) => void;
}

const VIEWS: Array<{ id: View; icon: string; label: string; title: string }> = [
  { id: 'chat', icon: '💬', label: 'Chat', title: 'Chatear con el agente' },
  { id: 'tasks', icon: '✅', label: 'Mis tareas', title: 'Ver y gestionar tus tareas' },
  {
    id: 'translate',
    icon: '🌐',
    label: 'Traducir documento',
    title: 'Traducir un documento al español',
  },
  {
    id: 'transcribe',
    icon: '🎬',
    label: 'Traducir audio/video',
    title: 'Transcribir y traducir un video o audio',
  },
  {
    id: 'live',
    icon: '🎧',
    label: 'Traducción en vivo',
    title: 'Escuchar y traducir en tiempo real el audio de otra pestaña o ventana',
  },
  {
    id: 'plans',
    icon: '💎',
    label: 'Planes',
    title: 'Ver planes y suscripciones',
  },
];

const STORAGE_KEY = 'solvity_sidebar_collapsed';

/**
 * Barra lateral vertical con las funcionalidades. Desplegable: expandida
 * muestra icono + texto; colapsada, solo iconos (así en celular sigue siendo
 * usable sin comerse la pantalla). Recuerda el estado entre visitas.
 */
export default function ViewTabs({ view, onChange, busyViews = [] }: Props) {
  const [collapsed, setCollapsed] = useState(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    // Sin preferencia guardada: colapsada en celular, expandida en escritorio.
    return saved !== null ? saved === '1' : window.innerWidth < 640;
  });

  const toggle = () => {
    setCollapsed((prev) => {
      localStorage.setItem(STORAGE_KEY, prev ? '0' : '1');
      return !prev;
    });
  };

  return (
    <nav
      aria-label="Funcionalidades"
      style={{
        width: collapsed ? 56 : 230,
        flexShrink: 0,
        transition: 'width 0.18s ease',
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        padding: 8,
        background: 'var(--color-bg-panel)',
        borderRight: '1px solid var(--color-border)',
        overflowY: 'auto',
        overflowX: 'hidden',
      }}
    >
      <button
        onClick={toggle}
        aria-expanded={!collapsed}
        title={collapsed ? 'Desplegar menú' : 'Contraer menú'}
        style={{ ...itemStyle(false), color: 'var(--color-text-muted)' }}
      >
        <span aria-hidden style={iconStyle}>
          {collapsed ? '»' : '«'}
        </span>
        {!collapsed && <span style={labelStyle}>Contraer</span>}
      </button>

      {VIEWS.map(({ id, icon, label, title }) => {
        const isActive = id === view;
        return (
          <button
            key={id}
            onClick={() => onChange(id)}
            aria-current={isActive ? 'page' : undefined}
            title={title}
            // Planes va pegado al fondo de la barra, separado de las funcionalidades.
            style={
              id === 'plans' ? { ...itemStyle(isActive), marginTop: 'auto' } : itemStyle(isActive)
            }
          >
            <span aria-hidden style={iconStyle}>
              {icon}
            </span>
            {!collapsed && <span style={labelStyle}>{label}</span>}
            {busyViews.includes(id) && (
              <span
                aria-label="En curso"
                style={{
                  marginLeft: 'auto',
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: 'var(--color-error)',
                  flexShrink: 0,
                }}
              />
            )}
          </button>
        );
      })}
    </nav>
  );
}

const iconStyle = {
  width: 24,
  textAlign: 'center',
  flexShrink: 0,
  fontSize: 16,
} as const;
const labelStyle = {
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
} as const;

function itemStyle(isActive: boolean) {
  return {
    display: 'flex',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    background: isActive ? 'var(--color-bg-elevated)' : 'transparent',
    color: isActive ? 'var(--color-text)' : 'var(--color-text-muted)',
    border: '1px solid',
    borderColor: isActive ? 'var(--color-border)' : 'transparent',
    borderRadius: 'var(--radius-md)',
    padding: '9px 10px',
    fontSize: 13.5,
    fontWeight: isActive ? 600 : 500,
    cursor: 'pointer',
    textAlign: 'left',
  } as const;
}
