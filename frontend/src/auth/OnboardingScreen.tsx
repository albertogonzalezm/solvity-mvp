import { CSSProperties, FormEvent, useState } from 'react';
import { useAuth } from './AuthContext';

const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Bogota';

// Zonas más comunes para el público objetivo; si la del navegador no está, se agrega arriba.
const COMMON_ZONES = [
  'America/Bogota',
  'America/Mexico_City',
  'America/Lima',
  'America/Santiago',
  'America/Argentina/Buenos_Aires',
  'America/Caracas',
  'America/New_York',
  'Europe/Madrid',
];

/** Formulario corto que se muestra una sola vez, tras el primer registro. */
export default function OnboardingScreen() {
  const { user, saveProfile } = useAuth();
  const [occupation, setOccupation] = useState('');
  const [goals, setGoals] = useState('');
  const [workSchedule, setWorkSchedule] = useState('');
  const [timeZone, setTimeZone] = useState(browserTimeZone());
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const zones = COMMON_ZONES.includes(timeZone) ? COMMON_ZONES : [timeZone, ...COMMON_ZONES];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await saveProfile({ occupation, goals, workSchedule, timeZone });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar.');
      setSaving(false);
    }
  };

  return (
    <div
      className="screen-shell"
      style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 'var(--pad-page)', overflowY: 'auto' }}
    >
      <form
        onSubmit={submit}
        style={{
          width: '100%',
          maxWidth: 440,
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
            {user?.fullName ? `Hola, ${user.fullName.split(' ')[0]}` : 'Bienvenido a SOLVITY'}
          </div>
          <div style={{ color: 'var(--color-text-muted)', fontSize: 13 }}>
            Cuéntanos un poco para que tu colega digital te ayude mejor.
          </div>
        </div>

        <label style={labelStyle}>
          ¿A qué te dedicas?
          <input required maxLength={200} value={occupation} onChange={(e) => setOccupation(e.target.value)} placeholder="Ej. Diseñadora freelance" style={inputStyle} />
        </label>
        <label style={labelStyle}>
          ¿Cuáles son tus principales objetivos?
          <textarea required rows={3} maxLength={1000} value={goals} onChange={(e) => setGoals(e.target.value)} placeholder="Ej. Entregar a tiempo y tener más tiempo libre" style={{ ...inputStyle, resize: 'vertical' }} />
        </label>
        <label style={labelStyle}>
          Horario de trabajo
          <input required maxLength={200} value={workSchedule} onChange={(e) => setWorkSchedule(e.target.value)} placeholder="Ej. Lunes a viernes, 8 a. m. a 5 p. m." style={inputStyle} />
        </label>
        <label style={labelStyle}>
          Zona horaria
          <select value={timeZone} onChange={(e) => setTimeZone(e.target.value)} style={inputStyle}>
            {zones.map((z) => (
              <option key={z} value={z}>
                {z.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        </label>

        {error && <div style={{ color: 'var(--color-error)', fontSize: 13 }}>{error}</div>}

        <button
          type="submit"
          disabled={saving}
          style={{
            background: 'var(--color-accent)',
            color: '#1a1200',
            border: 'none',
            borderRadius: 'var(--radius-md)',
            padding: '10px 0',
            fontWeight: 600,
            cursor: saving ? 'not-allowed' : 'pointer',
            opacity: saving ? 0.6 : 1,
          }}
        >
          Empezar
        </button>
      </form>
    </div>
  );
}

const labelStyle: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: 'var(--color-text-muted)' };
const inputStyle: CSSProperties = {
  background: 'var(--color-bg-elevated)',
  color: 'var(--color-text)',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius-md)',
  padding: '10px 12px',
  fontSize: 16,
  fontFamily: 'var(--font-body)',
};
