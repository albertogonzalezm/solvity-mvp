interface Props {
  isLoggedIn: boolean;
  onStartB2C: () => void;
}

// Correo al que llegan las solicitudes B2B. Si no está configurado, el botón
// se muestra como "Próximamente" en vez de apuntar a una dirección inventada.
const CONTACT_EMAIL = import.meta.env.VITE_CONTACT_EMAIL as string | undefined;

const PLANS = [
  {
    id: 'b2c',
    tag: 'B2C · PERSONAS',
    title: 'Plataforma SOLVITY',
    features: [
      'Organiza tareas y prioridades.',
      'Apoya planificación, seguimiento y recordatorios.',
      'Reduce carga mental y mejora la productividad.',
    ],
  },
  {
    id: 'b2b',
    tag: 'B2B · EMPRESAS',
    title: 'Acompañamiento para equipos',
    features: [
      'Diagnóstico de necesidades y casos de uso.',
      'Configuración de agentes IA para procesos específicos.',
      'Socialización, adopción y seguimiento inicial.',
    ],
  },
] as const;

export default function PlansView({ isLoggedIn, onStartB2C }: Props) {
  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 'var(--pad-page)' }}>
     <div style={{ maxWidth: 1100, margin: '0 auto' }}>
      <h1
        style={{
          fontFamily: 'var(--font-display)',
          fontSize: 'clamp(22px, 3vw, 30px)',
          margin: '0 0 4px',
        }}
      >
        Elige cómo quieres usar SOLVITY
      </h1>
      <p style={{ margin: '0 0 18px', color: 'var(--color-text-muted)', fontSize: 13.5 }}>
        Una suscripción para personas y un acompañamiento para empresas.
      </p>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
        {PLANS.map((plan) => (
          <section
            key={plan.id}
            style={{
              flex: '1 1 300px',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
              background: 'var(--color-bg-panel)',
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius-lg)',
              padding: 20,
            }}
          >
            <div
              style={{
                fontSize: 11.5,
                fontWeight: 700,
                letterSpacing: '0.08em',
                color: plan.id === 'b2c' ? 'var(--color-agent)' : 'var(--color-accent-text)',
              }}
            >
              {plan.tag}
            </div>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 19, margin: 0 }}>
              {plan.title}
            </h2>
            <ul
              style={{
                margin: 0,
                paddingLeft: 18,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                fontSize: 14,
                lineHeight: 1.45,
                flex: 1,
              }}
            >
              {plan.features.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            {plan.id === 'b2c' ? (
              <button onClick={onStartB2C} style={primaryButton}>
                {isLoggedIn ? 'Ir al chat' : 'Crear cuenta'}
              </button>
            ) : CONTACT_EMAIL ? (
              <a
                href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Acompañamiento SOLVITY para mi empresa')}`}
                style={{ ...primaryButton, textAlign: 'center', textDecoration: 'none' }}
              >
                Solicitar acompañamiento
              </a>
            ) : (
              <button disabled style={{ ...primaryButton, opacity: 0.5, cursor: 'not-allowed' }}>
                Próximamente
              </button>
            )}
          </section>
        ))}
      </div>
     </div>
    </div>
  );
}

const primaryButton = {
  background: 'var(--color-accent)',
  color: '#1a1200',
  border: 'none',
  borderRadius: 'var(--radius-md)',
  padding: '10px 0',
  fontWeight: 600,
  fontSize: 14,
  cursor: 'pointer',
} as const;
