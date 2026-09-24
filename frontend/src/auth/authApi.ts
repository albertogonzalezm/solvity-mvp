const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:3000/api';

export interface PublicUser {
  id: string;
  email: string;
  fullName?: string;
  emailVerified: boolean;
  onboardingCompleted: boolean;
  occupation: string | null;
  goals: string | null;
  workSchedule: string | null;
  timeZone: string;
  isAdmin: boolean;
}

export interface ProfileInput {
  occupation: string;
  goals: string;
  workSchedule: string;
  timeZone: string;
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
  fullName: string | undefined,
  acceptTerms: boolean,
): Promise<AuthResponse> {
  const res = await fetch(`${API_URL}/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, fullName, acceptTerms }),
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

export async function updateProfileRequest(token: string, profile: ProfileInput): Promise<PublicUser> {
  const res = await fetch(`${API_URL}/auth/profile`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(profile),
  });
  return handleResponse<PublicUser>(res);
}

async function postJson<T>(path: string, body: unknown, token?: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  return handleResponse<T>(res);
}

export const verifyEmailRequest = (token: string) => postJson<{ verified: boolean }>('/auth/verify-email', { token });

export const resendVerificationRequest = (authToken: string) =>
  postJson<{ sent?: boolean; alreadyVerified?: boolean }>('/auth/resend-verification', {}, authToken);

export const forgotPasswordRequest = (email: string) => postJson<{ ok: boolean }>('/auth/forgot-password', { email });

export const resetPasswordRequest = (token: string, password: string) =>
  postJson<{ ok: boolean }>('/auth/reset-password', { token, password });
