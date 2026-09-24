/** Zona horaria por defecto hasta que el onboarding guarde la de cada usuario. */
export const DEFAULT_TIME_ZONE = 'America/Bogota';

/** Desfase (ms) de `timeZone` respecto a UTC en el instante `at`. */
function zoneOffsetMs(timeZone: string, at: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return asUtc - Math.floor(at.getTime() / 1000) * 1000;
}

/** Inicio (00:00) del día calendario de `at` en `timeZone`, y el del día siguiente. */
export function dayBounds(timeZone = DEFAULT_TIME_ZONE, at = new Date()): { start: Date; end: Date } {
  const offset = zoneOffsetMs(timeZone, at);
  const local = new Date(at.getTime() + offset);
  const startLocal = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  const start = new Date(startLocal - offset);
  return { start, end: new Date(start.getTime() + 24 * 60 * 60 * 1000) };
}

/** Semana lunes-domingo que contiene a `at`: [lunes 00:00, lunes siguiente 00:00). */
export function weekBounds(timeZone = DEFAULT_TIME_ZONE, at = new Date()): { start: Date; end: Date } {
  const { start: today } = dayBounds(timeZone, at);
  const offset = zoneOffsetMs(timeZone, at);
  const weekday = new Date(today.getTime() + offset).getUTCDay(); // 0 = domingo
  const sinceMonday = (weekday + 6) % 7;
  const start = new Date(today.getTime() - sinceMonday * 24 * 60 * 60 * 1000);
  return { start, end: new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000) };
}

/**
 * Convierte una fecha en texto a Date. Si no trae zona horaria ("2026-09-25T09:00")
 * se interpreta en `timeZone`; si solo trae día ("2026-09-25") se toma el final de
 * ese día. Devuelve null si no es una fecha válida.
 */
export function parseDateInZone(value: string, timeZone = DEFAULT_TIME_ZONE): Date | null {
  const text = value.trim();
  let iso = text;
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    iso = `${text}T23:59:00`;
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(iso)) {
    const naive = new Date(`${iso}Z`);
    if (Number.isNaN(naive.getTime())) return null;
    // Primero se estima con el desfase de ese instante tratado como UTC.
    const guess = new Date(naive.getTime() - zoneOffsetMs(timeZone, naive));
    return new Date(naive.getTime() - zoneOffsetMs(timeZone, guess));
  }
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
