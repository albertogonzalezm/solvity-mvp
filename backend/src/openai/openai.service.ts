import {
  BadGatewayException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'crypto';

const OPENAI_TRANSCRIPTION_URL = 'https://api.openai.com/v1/audio/transcriptions';

/**
 * Proveedor distinto al de ai.service.ts a propósito: Anthropic no ofrece
 * transcripción de audio/video, así que esta es la única llamada del
 * proyecto que sale a OpenAI en vez de a Claude. Mismo patrón que
 * ai.service.ts (fetch directo, sin SDK) para no meter una dependencia
 * nueva solo por esto.
 */
@Injectable()
export class OpenAiService {
  private readonly logger = new Logger(OpenAiService.name);
  private readonly apiKey: string | undefined;
  private readonly model: string;
  private readonly liveTranslateModel: string;
  private readonly liveTranscriptionModel: string;

  constructor(config: ConfigService) {
    this.apiKey = config.get<string>('OPENAI_API_KEY');
    // gpt-4o-mini-transcribe: la mitad de precio que gpt-4o-transcribe o
    // whisper-1 ($0.003/min vs $0.006/min, según platform.openai.com/pricing
    // en 2026), calidad suficiente para transcribir voz. Configurable por si
    // hace falta más precisión.
    this.model = config.get<string>('WHISPER_MODEL') ?? 'gpt-4o-mini-transcribe';

    this.liveTranslateModel = config.get<string>('LIVE_TRANSLATE_MODEL') ?? 'gpt-realtime-translate';
    this.liveTranscriptionModel =
      config.get<string>('LIVE_TRANSCRIPTION_MODEL') ?? 'gpt-realtime-whisper';

    if (!this.apiKey) {
      this.logger.warn('OPENAI_API_KEY no está configurada. Define la variable en backend/.env');
    }
  }

  /**
   * Transcribe un archivo de audio/video a texto, en el idioma original (NO
   * traduce). `mimeType` y `fileName` van en el multipart para que la API
   * identifique el formato del archivo.
   */
  async transcribe(buffer: Buffer, fileName: string, mimeType: string): Promise<string> {
    if (!this.apiKey) {
      throw new InternalServerErrorException(
        'Falta configurar OPENAI_API_KEY en el backend (archivo .env) para transcribir video/audio.',
      );
    }

    const formData = new FormData();
    // El Buffer de Node no es un BlobPart válido para fetch/FormData sin
    // envolverlo — un Blob sí lo es. new Uint8Array(buffer) (no
    // buffer.buffer) porque Buffer es genérico sobre ArrayBufferLike
    // (podría ser un SharedArrayBuffer) y BlobPart pide un ArrayBuffer
    // concreto; envolverlo así copia a un Uint8Array respaldado por uno.
    // El nombre de archivo va como tercer argumento para que OpenAI infiera
    // el formato del contenedor.
    formData.append('file', new Blob([new Uint8Array(buffer)], { type: mimeType }), fileName);
    formData.append('model', this.model);

    let response: Response;
    try {
      response = await fetch(OPENAI_TRANSCRIPTION_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.apiKey}` },
        // Sin Content-Type manual: fetch arma el boundary del multipart solo
        // a partir del FormData, igual que ya se hace en el frontend al
        // subir archivos.
        body: formData,
      });
    } catch (err) {
      this.logger.error('No se pudo contactar la API de OpenAI', err as Error);
      throw new BadGatewayException('No se pudo contactar al proveedor de transcripción.');
    }

    if (!response.ok) {
      const errorBody = await response.text().catch(() => '');
      this.logger.error(`OpenAI respondió ${response.status}: ${errorBody}`);
      throw new BadGatewayException(
        `El proveedor de transcripción respondió con error (${response.status}).`,
      );
    }

    const data = (await response.json()) as { text?: string };
    return (data.text ?? '').trim();
  }

  /**
   * Crea un token efímero para una sesión de traducción en vivo
   * (gpt-realtime-translate, WebRTC desde el navegador). Se configura ya la
   * transcripción del idioma original para recibir también el texto fuente.
   * Precio: por minuto de audio (ver Context.md), no por tokens.
   */
  async createTranslationClientSecret(userId: string, targetLanguage: string): Promise<string> {
    if (!this.apiKey) {
      throw new InternalServerErrorException(
        'Falta configurar OPENAI_API_KEY en el backend (archivo .env) para traducir en vivo.',
      );
    }

    let response: Response;
    try {
      response = await fetch('https://api.openai.com/v1/realtime/translations/client_secrets', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
          // Identificador anónimo (hash) de quién usa el servicio, recomendado por OpenAI.
          'OpenAI-Safety-Identifier': createHash('sha256').update(userId).digest('hex'),
        },
        body: JSON.stringify({
          session: {
            model: this.liveTranslateModel,
            audio: {
              input: { transcription: { model: this.liveTranscriptionModel } },
              output: { language: targetLanguage },
            },
          },
        }),
      });
    } catch (err) {
      this.logger.error('No se pudo contactar la API de OpenAI', err as Error);
      throw new BadGatewayException('No se pudo contactar al proveedor de traducción en vivo.');
    }

    if (!response.ok) {
      const errorBody = await response.text().catch(() => '');
      this.logger.error(`OpenAI respondió ${response.status}: ${errorBody}`);
      throw new BadGatewayException(
        `El proveedor de traducción en vivo respondió con error (${response.status}).`,
      );
    }

    const data = (await response.json()) as { value?: string };
    if (!data.value) {
      throw new BadGatewayException('El proveedor no devolvió un token de sesión.');
    }
    return data.value;
  }
}
