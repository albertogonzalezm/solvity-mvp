import { CSSProperties, FormEvent, useState } from 'react';
import { submitB2bLead } from '../services/leadsApi';

interface Props {
  isLoggedIn: boolean;
  onStartB2C: () => void;
}

// Link de pago de Wompi (se hornea en el build). Sin él, la tarjeta B2C no
// muestra botón de pago. El cobro es manual: se activa a quien pague.
const WOMPI_URL = import.meta.env.VITE_WOMPI_PAYMENT_URL as string | undefined;
// Correo al que se escribe el comprobante de pago (opcional).
const CONTACT_EMAIL = import.meta.env.VITE_CONTACT_EMAIL as string | undefined;

const B2C_FEATURES = [
  'Organiza tareas y prioridades.',
  'Apoya planificación, seguimiento y recordatorios por correo.',
  'Reduce carga mental y mejora la productividad.',
];

const B2B_FEATURES = [
  'Diagnóstico de procesos.',
  'Configuración de un agente IA para un caso de uso.',
  'Pruebas con el equipo.',
  'Capacitación.',
  'Un mes de acompañamiento.',
];

export default function PlansView({ isLoggedIn, onStartB2C }: Props) {
  const [leadOpen, setLeadOpen] = useState(false);

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: 'var(--pad-page)' }}>
      <div style={{ maxWidth: 1100, margin: '0 auto' }}>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(22px, 3vw, 30px)', margin: '0 0 4px' }}>
          Elige cómo quieres usar SOLVITY
        </h1>
        <p style={{ margin: '0 0 18px', color: 'var(--color-text-muted)', fontSize: 13.5 }}>
          Una suscripción para personas y un acompañamiento para empresas.
        </p>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
          <section style={cardStyle}>
            <div style={{ ...tagStyle, color: 'var(--color-agent)' }}>B2C · PERSONAS</div>
            <h2 style={titleStyle}>Plataforma SOLVITY</h2>
            <div>
              <span style={{ fontFamily: 'var(--font-display)', fontSize: 32, fontWeight: 700 }}>$39.900</span>
              <span style={{ color: 'var(--color-text-muted)', fontSize: 14 }}> /mes</span>
            </div>
            <div
              style={{
                alignSelf: 'flex-start',
                background: 'var(--color-bg-elevated)',
                color: 'var(--color-accent-text)',
                fontWeight: 600,
                fontSize: 12.5,
                padding: '4px 10px',
                borderRadius: 999,
              }}
            >
              20% de descuento el primer mes
            </div>
            <ul style={listStyle}>
              {B2C_FEATURES.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            {WOMPI_URL && isLoggedIn ? (
              <>
                <a href={WOMPI_URL} target="_blank" rel="noopener noreferrer" style={{ ...primaryButton, textAlign: 'center', textDecoration: 'none' }}>
                  Pagar con Wompi
                </a>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--color-text-muted)' }}>
                  Activamos tu plan manualmente tras confirmar el pago
                  {CONTACT_EMAIL ? (
                    <>
                      {' '}
                      (escríbenos a <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> con tu comprobante)
                    </>
                  ) : null}
                  .
                </p>
              </>
            ) : isLoggedIn ? (
              <button disabled style={{ ...primaryButton, opacity: 0.5, cursor: 'not-allowed' }}>
                Pago disponible pronto
              </button>
            ) : (
              <button onClick={onStartB2C} style={primaryButton}>
                Crear cuenta
              </button>
            )}
          </section>

          <section style={cardStyle}>
            <div style={{ ...tagStyle, color: 'var(--color-accent-text)' }}>B2B · EMPRESAS</div>
            <h2 style={titleStyle}>Acompañamiento para equipos</h2>
            <div>
              <span style={{ fontFamily: 'var(--font-display)', fontSize: 32, fontWeight: 700 }}>$2.200.000</span>
              <span style={{ color: 'var(--color-text-muted)', fontSize: 14 }}> por implementación</span>
            </div>
            <ul style={listStyle}>
              {B2B_FEATURES.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--color-text-muted)' }}>
              El precio final se confirma en la propuesta según el alcance. No se paga en línea: se factura y se
              cobra por transferencia cuando aceptas la propuesta.
            </p>
            <button onClick={() => setLeadOpen(true)} style={primaryButton}>
              Agenda una reunión gratuita (30 min)
            </button>
          </section>
        </div>

        <p style={{ marginTop: 20, fontSize: 12.5, color: 'var(--color-text-muted)' }}>
          <a href="/terminos" style={{ color: 'inherit' }}>Términos</a> ·{' '}
          <a href="/privacidad" style={{ color: 'inherit' }}>Política de datos</a>
        </p>
      </div>

      {leadOpen && <LeadModal onClose={() => setLeadOpen(false)} />}
    </div>
  );
}

function LeadModal({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({ company: '', employees: '', process: '', name: '', email: '', whatsapp: '' });
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm({ ...form, [key]: e.target.value });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatus('sending');
    try {
      await submitB2bLead(form);
      setStatus('sent');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar.');
      setStatus('idle');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Agenda una reunión gratuita"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(20, 20, 30, 0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'var(--pad-page)',
        zIndex: 50,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 460,
          maxHeight: '100%',
          overflowY: 'auto',
          background: 'var(--color-bg-panel)',
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius-lg)',
          padding: 'clamp(18px, 5vw, 26px)',
        }}
      >
        {status === 'sent' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 style={titleStyle}>¡Gracias!</h2>
            <p style={{ margin: 0 }}>Te contactaremos en menos de 24 horas.</p>
            <button onClick={onClose} style={primaryButton}>Cerrar</button>
          </div>
        ) : (
          <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 style={titleStyle}>Agenda una reunión gratuita (30 min)</h2>
            <input required maxLength={200} placeholder="Empresa" value={form.company} onChange={set('company')} style={inputStyle} />
            <input required maxLength={50} placeholder="Número de empleados" inputMode="numeric" value={form.employees} onChange={set('employees')} style={inputStyle} />
            <textarea required rows={3} maxLength={2000} placeholder="Proceso que quieres mejorar" value={form.process} onChange={set('process')} style={{ ...inputStyle, resize: 'vertical' }} />
            <input required maxLength={200} placeholder="Tu nombre" value={form.name} onChange={set('name')} style={inputStyle} />
            <input required type="email" maxLength={200} placeholder="Correo" value={form.email} onChange={set('email')} style={inputStyle} />
            <input required type="tel" maxLength={50} placeholder="WhatsApp (ej. +57 300 123 4567)" value={form.whatsapp} onChange={set('whatsapp')} style={inputStyle} />
            {error && <div style={{ color: 'var(--color-error)', fontSize: 13 }}>{error}</div>}
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" disabled={status === 'sending'} style={{ ...primaryButton, flex: 1, opacity: status === 'sending' ? 0.6 : 1 }}>
                {status === 'sending' ? 'Enviando…' : 'Enviar'}
              </button>
              <button type="button" onClick={onClose} style={ghostButton}>Cancelar</button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

const cardStyle: CSSProperties = {
  flex: '1 1 300px',
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
  background: 'var(--color-bg-panel)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius-lg)',
  padding: 20,
};
const tagStyle: CSSProperties = { fontSize: 11.5, fontWeight: 700, letterSpacing: '0.08em' };
const titleStyle: CSSProperties = { fontFamily: 'var(--font-display)', fontSize: 19, margin: 0 };
const listStyle: CSSProperties = {
  margin: 0,
  paddingLeft: 18,
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  fontSize: 14,
  lineHeight: 1.45,
  flex: 1,
};
const primaryButton: CSSProperties = {
  background: 'var(--color-accent)',
  color: '#1a1200',
  border: 'none',
  borderRadius: 'var(--radius-md)',
  padding: '10px 0',
  fontWeight: 600,
  fontSize: 14,
  cursor: 'pointer',
};
const ghostButton: CSSProperties = {
  background: 'transparent',
  color: 'var(--color-text)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius-md)',
  padding: '10px 14px',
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
