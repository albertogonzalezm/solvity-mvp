const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';

export interface PublicUser {
  id: string;
  email: string;
  fullName?: string;
}

interface AuthResponse {
  accessToken: string;
  user: PublicUser;
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => ({}) as { message?: string | string[] });
    const message = Array.isArray(body?.message) ? body.message.join(' ') : body?.message;
    throw new Error(message || `Error de autenticación (HTTP ${res.status})`);
  }
  return res.json() as Promise<T>;
}

export async function registerRequest(
  email: string,
  password: string,
  fullName?: string,
): Promise<AuthResponse> {
  const res = await fetch(`${API_URL}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, fullName }),
  });
  return handleResponse<AuthResponse>(res);
}

export async function loginRequest(email: string, password: string): Promise<AuthResponse> {
  const res = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return handleResponse<AuthResponse>(res);
}

export async function meRequest(token: string): Promise<PublicUser> {
  const res = await fetch(`${API_URL}/auth/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return handleResponse<PublicUser>(res);
}
