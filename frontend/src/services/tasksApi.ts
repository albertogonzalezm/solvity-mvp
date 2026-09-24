const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';

export type TaskPriority = 'alta' | 'media' | 'baja';
export type TaskStatus = 'pendiente' | 'hecha';
export type TaskFilter = 'hoy' | 'semana' | 'pendientes';

export interface Task {
  id: string;
  title: string;
  description: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  dueAt: string | null;
  remindAt: string | null;
  createdAt: string;
  completedAt: string | null;
}

export interface TaskInput {
  title: string;
  description?: string | null;
  priority?: TaskPriority;
  status?: TaskStatus;
  dueAt?: string | null;
  remindAt?: string | null;
}

async function request<T>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}) as { message?: string | string[] });
    const message = Array.isArray(body?.message) ? body.message.join(' ') : body?.message;
    throw new Error(message || `Error del servidor (HTTP ${res.status})`);
  }
  return res.json() as Promise<T>;
}

export async function listTasks(filter: TaskFilter, token: string): Promise<Task[]> {
  const data = await request<{ tasks: Task[] }>(`/tasks?filter=${filter}`, token);
  return data.tasks;
}

export const createTask = (input: TaskInput, token: string) =>
  request<Task>('/tasks', token, { method: 'POST', body: JSON.stringify(input) });

export const updateTask = (id: string, patch: Partial<TaskInput>, token: string) =>
  request<Task>(`/tasks/${id}`, token, { method: 'PATCH', body: JSON.stringify(patch) });

export const deleteTask = (id: string, token: string) =>
  request<{ deleted: boolean }>(`/tasks/${id}`, token, { method: 'DELETE' });
