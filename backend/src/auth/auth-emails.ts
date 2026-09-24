import { escapeHtml } from '../mail/mail.service';

const layout = (title: string, body: string, buttonLabel: string, url: string) => `<div style="font-family:sans-serif;max-width:480px">
<h2>${escapeHtml(title)}</h2>
${body}
<p><a href="${escapeHtml(url)}" style="display:inline-block;background:#e8a33d;color:#1a1200;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">${escapeHtml(buttonLabel)}</a></p>
<p style="color:#666;font-size:13px">Si el botón no funciona, copia este enlace en tu navegador:<br>${escapeHtml(url)}</p>
</div>`;

export const verifyEmailHtml = (url: string) =>
  layout('Confirma tu correo en SOLVITY', '<p>Gracias por registrarte. Confirma tu correo para empezar a usar la plataforma. El enlace vale 24 horas.</p>', 'Confirmar correo', url);

export const resetPasswordHtml = (url: string) =>
  layout(
    'Restablece tu contraseña',
    '<p>Recibimos una solicitud para cambiar tu contraseña de SOLVITY. El enlace vale 1 hora. Si no fuiste tú, ignora este correo: tu contraseña no cambia.</p>',
    'Crear nueva contraseña',
    url,
  );
