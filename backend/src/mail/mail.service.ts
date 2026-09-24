import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const DEFAULT_RESEND_API_URL = 'https://api.resend.com/emails';

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Envío de correo transaccional con Resend (plan gratuito). */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly apiKey: string | undefined;
  private readonly from: string;
  private readonly apiUrl: string;

  constructor(config: ConfigService) {
    this.apiKey = config.get<string>('RESEND_API_KEY');
    this.from = config.get<string>('MAIL_FROM') ?? 'SOLVITY <onboarding@resend.dev>';
    // Solo para pruebas locales contra un servidor falso; en producción no se define.
    this.apiUrl = config.get<string>('MAIL_API_URL') ?? DEFAULT_RESEND_API_URL;
    if (!this.apiKey) {
      this.logger.warn('RESEND_API_KEY no está configurada: los correos NO se enviarán.');
    }
  }

  get isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  /** Lanza si el envío falla, para que quien llama decida si reintenta. */
  async send(to: string | string[], subject: string, html: string): Promise<void> {
    if (!this.apiKey) throw new Error('RESEND_API_KEY no configurada');
    const res = await fetch(this.apiUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: this.from, to, subject, html }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Resend respondió ${res.status}: ${body}`);
    }
  }
}
