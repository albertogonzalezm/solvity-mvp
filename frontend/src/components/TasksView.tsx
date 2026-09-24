import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  Task,
  TaskFilter,
  TaskPriority,
  createTask,
  deleteTask,
  listTasks,
  updateTask,
} from '../services/tasksApi';

const FILTERS: Array<{ id: TaskFilter; label: string }> = [
  { id: 'hoy', label: 'Hoy' },
  { id: 'semana', label: 'Esta semana' },
  { id: 'pendientes', label: 'Pendientes' },
];

const PRIORITY_COLOR: Record<TaskPriority, string> = {
  alta: 'var(--color-error)',
  media: 'var(--color-accent)',
  baja: 'var(--color-agent)',
};

const formatDate = (iso: string) =>
  new Date(iso).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' });

/** ISO -> valor de <input type="datetime-local"> en hora local. */
function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const fromLocalInput = (value: string): string | null =>
  value ? new Date(value).toISOString() : null;

interface Draft {
  title: string;
  description: string;
  priority: TaskPriority;
  dueAt: string;
  remindAt: string;
}

const emptyDraft: Draft = { title: '', description: '', priority: 'media', dueAt: '', remindAt: '' };

export default function TasksView({ token }: { token: string }) {
  const [filter, setFilter] = useState<TaskFilter>('hoy');
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // null = sin formulario; 'new' = nueva tarea; otro valor = id de la tarea que se edita.
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setTasks(await listTasks(filter, token));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las tareas.');
    } finally {
      setLoading(false);
    }
  }, [filter, token]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (action: () => Promise<unknown>) => {
    try {
      await action();
      setEditing(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo completar la acción.');
    }
  };

  const startEdit = (task: Task) => {
    setDraft({
      title: task.title,
      description: task.description ?? '',
      priority: task.priority,
      dueAt: toLocalInput(task.dueAt),
      remindAt: toLocalInput(task.remindAt),
    });
    setEditing(task.id);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const body = {
      title: draft.title,
      description: draft.description || null,
      priority: draft.priority,
      dueAt: fromLocalInput(draft.dueAt),
      remindAt: fromLocalInput(draft.remindAt),
    };
    run(() => (editing === 'new' ? createTask(body, token) : updateTask(editing!, body, token)));
  };

  const form = (
    <form onSubmit={submit} style={cardStyle}>
      <input
        required
        maxLength={200}
        placeholder="¿Qué hay que hacer?"
        value={draft.title}
        onChange={(e) => setDraft({ ...draft, title: e.target.value })}
        style={inputStyle}
      />
      <textarea
        placeholder="Detalle (opcional)"
        rows={2}
        maxLength={2000}
        value={draft.description}
        onChange={(e) => setDraft({ ...draft, description: e.target.value })}
        style={{ ...inputStyle, resize: 'vertical' }}
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        <label style={labelStyle}>
          Prioridad
          <select
            value={draft.priority}
            onChange={(e) => setDraft({ ...draft, priority: e.target.value as TaskPriority })}
            style={inputStyle}
          >
            <option value="alta">Alta</option>
            <option value="media">Media</option>
            <option value="baja">Baja</option>
          </select>
        </label>
        <label style={labelStyle}>
          Vence
          <input
            type="datetime-local"
            value={draft.dueAt}
            onChange={(e) => setDraft({ ...draft, dueAt: e.target.value })}
            style={inputStyle}
          />
        </label>
        <label style={labelStyle}>
          Recordarme (por correo)
          <input
            type="datetime-local"
            value={draft.remindAt}
            onChange={(e) => setDraft({ ...draft, remindAt: e.target.value })}
            style={inputStyle}
          />
        </label>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="submit" style={primaryButton}>
          Guardar
        </button>
        <button type="button" onClick={() => setEditing(null)} style={ghostButton}>
          Cancelar
        </button>
      </div>
    </form>
  );

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 'var(--pad-page)' }}>
      <div style={{ maxWidth: 760, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(22px, 3vw, 28px)', margin: 0, flex: 1 }}>
            Mis tareas
          </h1>
          <button
            onClick={() => {
              setDraft(emptyDraft);
              setEditing('new');
            }}
            style={primaryButton}
          >
            + Nueva
          </button>
        </div>

        <div role="tablist" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
          {FILTERS.map((f) => (
            <button
              key={f.id}
              role="tab"
              aria-selected={filter === f.id}
              onClick={() => setFilter(f.id)}
              style={{
                ...ghostButton,
                background: filter === f.id ? 'var(--color-bg-elevated)' : 'transparent',
                fontWeight: filter === f.id ? 600 : 500,
              }}
            >
              {f.label}
            </button>
          ))}
        </div>

        {error && <div style={{ color: 'var(--color-error)', fontSize: 13, marginBottom: 10 }}>{error}</div>}
        {editing === 'new' && <div style={{ marginBottom: 10 }}>{form}</div>}

        {loading && tasks.length === 0 ? (
          <p style={mutedStyle}>Cargando…</p>
        ) : tasks.length === 0 ? (
          <p style={mutedStyle}>
            No hay tareas aquí. Pídele al agente que organice tus pendientes o crea una con “+ Nueva”.
          </p>
        ) : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {tasks.map((task) => {
              const done = task.status === 'hecha';
              const overdue = !done && task.dueAt !== null && new Date(task.dueAt) < new Date();
              return (
                <li key={task.id}>
                  {editing === task.id ? (
                    form
                  ) : (
                    <div style={{ ...cardStyle, flexDirection: 'row', alignItems: 'flex-start', borderLeft: `4px solid ${PRIORITY_COLOR[task.priority]}` }}>
                      <input
                        type="checkbox"
                        checked={done}
                        aria-label={done ? 'Marcar como pendiente' : 'Marcar como hecha'}
                        onChange={() =>
                          run(() => updateTask(task.id, { status: done ? 'pendiente' : 'hecha' }, token))
                        }
                        style={{ width: 20, height: 20, marginTop: 2, flexShrink: 0, accentColor: 'var(--color-agent)' }}
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            fontWeight: 600,
                            fontSize: 14.5,
                            overflowWrap: 'anywhere',
                            textDecoration: done ? 'line-through' : 'none',
                            opacity: done ? 0.55 : 1,
                          }}
                        >
                          {task.title}
                        </div>
                        {task.description && (
                          <div style={{ ...mutedStyle, margin: '2px 0 0', overflowWrap: 'anywhere' }}>{task.description}</div>
                        )}
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 12px', fontSize: 12.5, marginTop: 4 }}>
                          <span style={{ color: PRIORITY_COLOR[task.priority], fontWeight: 600 }}>
                            Prioridad {task.priority}
                          </span>
                          {task.dueAt && (
                            <span style={{ color: overdue ? 'var(--color-error)' : 'var(--color-text-muted)' }}>
                              {overdue ? 'Atrasada · ' : 'Vence '}
                              {formatDate(task.dueAt)}
                            </span>
                          )}
                          {task.remindAt && (
                            <span style={{ color: 'var(--color-text-muted)' }}>⏰ {formatDate(task.remindAt)}</span>
                          )}
                        </div>
                      </div>
                      <button onClick={() => startEdit(task)} style={iconButton} title="Editar" aria-label="Editar">
                        ✏️
                      </button>
                      <button
                        onClick={() => {
                          if (window.confirm(`¿Eliminar “${task.title}”?`)) run(() => deleteTask(task.id, token));
                        }}
                        style={iconButton}
                        title="Eliminar"
                        aria-label="Eliminar"
                      >
                        🗑️
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

const mutedStyle = { color: 'var(--color-text-muted)', fontSize: 13.5 } as const;
const cardStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
  background: 'var(--color-bg-panel)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius-md)',
  padding: 12,
} as const;
const inputStyle = {
  width: '100%',
  font: 'inherit',
  fontSize: 'var(--font-input)',
  padding: '8px 10px',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius-md)',
  background: 'var(--color-bg)',
  color: 'var(--color-text)',
} as const;
const labelStyle = {
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  fontSize: 12,
  color: 'var(--color-text-muted)',
  flex: '1 1 160px',
} as const;
const primaryButton = {
  background: 'var(--color-accent)',
  color: '#1a1200',
  border: 'none',
  borderRadius: 'var(--radius-md)',
  padding: '8px 14px',
  fontWeight: 600,
  fontSize: 13.5,
  cursor: 'pointer',
} as const;
const ghostButton = {
  background: 'transparent',
  color: 'var(--color-text)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius-md)',
  padding: '7px 12px',
  fontSize: 13.5,
  cursor: 'pointer',
} as const;
const iconButton = {
  background: 'transparent',
  border: 'none',
  cursor: 'pointer',
  fontSize: 15,
  padding: 4,
  flexShrink: 0,
} as const;
