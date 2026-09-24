import { CSSProperties, FormEvent, useState } from 'react';
import { useAuth } from './AuthContext';
import { forgotPasswordRequest } from './authApi';

export default function AuthScreen({
  initialMode = 'login',
  onBack,
}: {
  initialMode?: 'login' | 'register';
  onBack?: () => void;
}) {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>(initialMode);
  const [notice, setNotice] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      if (mode === 'forgot') {
        await forgotPasswordRequest(email);
        setNotice('Si ese correo está registrado, te enviamos un enlace para crear una nueva contraseña. Revisa también el spam.');
      } else if (mode === 'login') {
        await login(email, password);
      } else {
        await register(email, password, fullName || undefined, acceptTerms);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Algo salió mal.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="screen-shell"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'var(--pad-page)',
      }}
    >
      <form
        onSubmit={handleSubmit}
        style={{
          width: '100%',
          maxWidth: 380,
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
          <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 22 }}>
            SOLVITY
          </div>
          <div style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>
            {mode === 'login' ? 'Ingresa a tu cuenta' : mode === 'forgot' ? 'Recupera tu contraseña' : 'Crea tu cuenta'}
          </div>
        </div>

        {mode === 'register' && (
          <input
            type="text"
            placeholder="Nombre completo (opcional)"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            style={inputStyle}
          />
        )}
        <input
          type="email"
          placeholder="Correo electrónico"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          style={inputStyle}
        />
        {mode !== 'forgot' && <input
          type="password"
          placeholder="Contraseña"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={mode === 'register' ? 8 : undefined}
          style={inputStyle}
        />}

        {mode === 'register' && (
          <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13, lineHeight: 1.4 }}>
            <input
              type="checkbox"
              checked={acceptTerms}
              onChange={(e) => setAcceptTerms(e.target.checked)}
              required
              style={{ width: 18, height: 18, marginTop: 1, flexShrink: 0, accentColor: 'var(--color-agent)' }}
            />
            <span>
              Acepto los{' '}
              <a href="/terminos" target="_blank" rel="noopener" style={{ color: 'var(--color-agent)' }}>
                Términos
              </a>{' '}
              y la{' '}
              <a href="/privacidad" target="_blank" rel="noopener" style={{ color: 'var(--color-agent)' }}>
                Política de tratamiento de datos
              </a>{' '}
              (Ley 1581 de 2012)
            </span>
          </label>
        )}

        {error && <div style={{ color: 'var(--color-error)', fontSize: 13 }}>{error}</div>}
        {notice && <div style={{ color: 'var(--color-agent)', fontSize: 13 }}>{notice}</div>}

        <button
          type="submit"
          disabled={isSubmitting}
          style={{
            background: 'var(--color-accent)',
            color: '#1a1200',
            border: 'none',
            borderRadius: 'var(--radius-md)',
            padding: '10px 0',
            fontWeight: 600,
            cursor: isSubmitting ? 'not-allowed' : 'pointer',
            opacity: isSubmitting ? 0.6 : 1,
          }}
        >
          {mode === 'login' ? 'Ingresar' : mode === 'forgot' ? 'Enviar enlace' : 'Crear cuenta'}
        </button>

        {mode === 'login' && (
          <button
            type="button"
            onClick={() => {
              setMode('forgot');
              setError(null);
            }}
            style={{ background: 'transparent', border: 'none', color: 'var(--color-text-muted)', fontSize: 13, cursor: 'pointer' }}
          >
            ¿Olvidaste tu contraseña?
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setMode(mode === 'register' ? 'login' : mode === 'login' ? 'register' : 'login');
            setError(null);
            setNotice(null);
          }}
          style={{
            background: 'transparent',
            border: 'none',
            color: 'var(--color-agent)',
            fontSize: 13,
            cursor: 'pointer',
          }}
        >
          {mode === 'login' ? '¿No tienes cuenta? Regístrate' : mode === 'forgot' ? '← Volver a ingresar' : '¿Ya tienes cuenta? Ingresa'}
        </button>

        {onBack && (
          <button
            type="button"
            onClick={onBack}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--color-text-muted)',
              fontSize: 13,
              cursor: 'pointer',
            }}
          >
            ← Ver planes
          </button>
        )}
      </form>
    </div>
  );
}

const inputStyle: CSSProperties = {
  background: 'var(--color-bg-elevated)',
  color: 'var(--color-text)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius-md)',
  padding: '10px 12px',
  // 16px fijo: por debajo de eso, Safari de iOS hace zoom al enfocar el campo.
  fontSize: 16,
  fontFamily: 'var(--font-body)',
};
