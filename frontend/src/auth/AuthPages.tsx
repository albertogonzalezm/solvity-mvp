import { CSSProperties, FormEvent, ReactNode, useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { resendVerificationRequest, resetPasswordRequest, verifyEmailRequest } from './authApi';

function Card({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div
      className="screen-shell"
      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'var(--pad-page)' }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 400,
          background: 'var(--color-bg-panel)',
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius-lg)',
          padding: 'clamp(20px, 6vw, 28px)',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div>
          <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 22 }}>{title}</div>
          {subtitle && <div style={{ color: 'var(--color-text-muted)', fontSize: 13.5, marginTop: 4, lineHeight: 1.45 }}>{subtitle}</div>}
        </div>
        {children}
      </div>
    </div>
  );
}

const tokenFromUrl = () => new URLSearchParams(window.location.search).get('token') ?? '';

/** Página del enlace del correo de bienvenida (/verificar?token=...). */
export function VerifyEmailPage() {
  const [state, setState] = useState<'loading' | 'ok' | 'error'>('loading');
  const [error, setError] = useState('');
  // StrictMode ejecuta los efectos dos veces en desarrollo; el token es de un solo uso.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    verifyEmailRequest(tokenFromUrl())
      .then(() => setState('ok'))
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'No se pudo verificar.');
        setState('error');
      });
  }, []);

  return (
    <Card
      title={state === 'ok' ? '¡Correo confirmado!' : state === 'error' ? 'No pudimos confirmarlo' : 'Confirmando tu correo…'}
      subtitle={state === 'error' ? error : undefined}
    >
      {state !== 'loading' && (
        <a href="/" style={{ ...buttonStyle, textAlign: 'center', textDecoration: 'none' }}>
          {state === 'ok' ? 'Entrar a SOLVITY' : 'Volver a SOLVITY'}
        </a>
      )}
    </Card>
  );
}

/** Página del enlace de recuperación (/restablecer?token=...). */
export function ResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await resetPasswordRequest(tokenFromUrl(), password);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar la contraseña.');
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <Card title="Contraseña actualizada" subtitle="Ya puedes ingresar con tu nueva contraseña.">
        <a href="/" style={{ ...buttonStyle, textAlign: 'center', textDecoration: 'none' }}>
          Ingresar
        </a>
      </Card>
    );
  }

  return (
    <Card title="Crea una nueva contraseña">
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <input
          type="password"
          required
          minLength={8}
          maxLength={72}
          placeholder="Nueva contraseña (mín. 8 caracteres)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          style={inputStyle}
        />
        {error && <div style={{ color: 'var(--color-error)', fontSize: 13 }}>{error}</div>}
        <button type="submit" disabled={busy} style={{ ...buttonStyle, opacity: busy ? 0.6 : 1 }}>
          Guardar contraseña
        </button>
      </form>
    </Card>
  );
}

/** Pantalla que bloquea la app mientras el correo de la cuenta no esté confirmado. */
export function VerifyEmailGate() {
  const { user, token, refreshUser, logout } = useAuth();
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const resend = async () => {
    if (!token) return;
    setBusy(true);
    try {
      const res = await resendVerificationRequest(token);
      setMessage(res.sent === false ? 'Espera un minuto antes de pedir otro correo.' : 'Listo, te enviamos un nuevo correo.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'No se pudo reenviar.');
    } finally {
      setBusy(false);
    }
  };

  const check = async () => {
    setBusy(true);
    try {
      await refreshUser();
      setMessage('Aún no aparece confirmado. Abre el enlace del correo y vuelve a intentarlo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card
      title="Confirma tu correo"
      subtitle={`Te enviamos un enlace a ${user?.email}. Ábrelo para activar tu cuenta (revisa también el spam).`}
    >
      {message && <div style={{ color: 'var(--color-agent)', fontSize: 13 }}>{message}</div>}
      <button onClick={check} disabled={busy} style={buttonStyle}>
        Ya lo confirmé
      </button>
      <button onClick={resend} disabled={busy} style={ghostStyle}>
        Reenviar correo
      </button>
      <button onClick={logout} style={{ ...ghostStyle, border: 'none', color: 'var(--color-text-muted)' }}>
        Cerrar sesión
      </button>
    </Card>
  );
}

const buttonStyle: CSSProperties = {
  background: 'var(--color-accent)',
  color: '#1a1200',
  border: 'none',
  borderRadius: 'var(--radius-md)',
  padding: '10px 0',
  fontWeight: 600,
  fontSize: 14,
  cursor: 'pointer',
};
const ghostStyle: CSSProperties = {
  background: 'transparent',
  color: 'var(--color-text)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius-md)',
  padding: '10px 0',
  fontSize: 14,
  cursor: 'pointer',
};
const inputStyle: CSSProperties = {
  background: 'var(--color-bg-elevated)',
  color: 'var(--color-text)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius-md)',
  padding: '10px 12px',
  fontSize: 16,
  fontFamily: 'var(--font-body)',
};
