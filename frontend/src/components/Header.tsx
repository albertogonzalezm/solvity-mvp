import { useAuth } from '../auth/AuthContext';

interface Props {
  onLogin?: () => void;
}

export default function Header({ onLogin }: Props) {
  const { user, logout } = useAuth();

  return (
    <header
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: 'var(--pad-panel-y) var(--pad-panel-x)',
        borderBottom: '1px solid var(--color-border)',
        background: 'var(--color-bg-panel)',
        flexWrap: 'wrap',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span
          aria-hidden
          style={{
            width: 10,
            height: 10,
            borderRadius: '50%',
            background: 'var(--color-agent)',
            boxShadow: '0 0 0 4px rgba(11, 138, 114, 0.15)',
          }}
        />
        <div>
          <div
            style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 700,
              fontSize: 18,
              letterSpacing: '-0.01em',
            }}
          >
            SOLVITY
          </div>
          <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
            Tu colega digital · MVP
          </div>
        </div>
      </div>

      {user && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
          {/* Un correo largo empuja el botón de salir fuera de pantalla en celular. */}
          <span className="hide-on-mobile" style={{ color: 'var(--color-text-muted)' }}>
            {user.email}
          </span>
          <button
            onClick={logout}
            style={{
              background: 'transparent',
              border: '1px solid var(--color-border)',
              color: 'var(--color-text)',
              borderRadius: 'var(--radius-md)',
              padding: '6px 12px',
              cursor: 'pointer',
              fontSize: 12.5,
            }}
          >
            Cerrar sesión
          </button>
        </div>
      )}

      {!user && onLogin && (
        <button
          onClick={onLogin}
          style={{
            background: 'var(--color-accent)',
            color: '#1a1200',
            border: 'none',
            borderRadius: 'var(--radius-md)',
            padding: '6px 14px',
            cursor: 'pointer',
            fontSize: 12.5,
            fontWeight: 600,
          }}
        >
          Ingresar
        </button>
      )}
    </header>
  );
}
