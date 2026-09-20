import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OpenAiService } from '../openai/openai.service';
import { QuotaService } from '../quota/quota.service';
import { splitIntoChunks } from '../translation/chunking';
import { TranslationResult, TranslationService } from '../translation/translation.service';

/**
 * Formatos que acepta la API de transcripción de OpenAI directamente —
 * verificado contra developers.openai.com/api/docs/guides/speech-to-text
 * en 2026. OJO: NO incluye .mov, el formato por defecto de video en iPhone.
 * Convertirlo requeriría ffmpeg en el servidor, fuera de alcance por ahora.
 */
const ALLOWED_EXTENSIONS = new Set(['mp3', 'mp4', 'mpeg', 'mpga', 'm4a', 'wav', 'webm']);

/** Mismo tamaño objetivo de fragmento que usa la traducción de documentos. */
const CHUNK_TARGET_CHARS = 8000;

function getExtension(fileName: string): string {
  const parts = fileName.split('.');
  return parts.length > 1 ? parts.pop()!.toLowerCase() : '';
}

function toTranscriptFileName(originalName: string): string {
  const withoutExtension = originalName.replace(/\.[^.]+$/, '');
  return `${withoutExtension || 'video'}.es.txt`;
}

@Injectable()
export class TranscriptionService {
  private readonly logger = new Logger(TranscriptionService.name);
  private readonly maxUploadSizeMb: number;
  private readonly maxTranslationChars: number;
  private readonly liveSessionQuotaUnits: number;
  private readonly liveMaxMinutes: number;

  constructor(
    private readonly openAiService: OpenAiService,
    private readonly translationService: TranslationService,
    private readonly quotaService: QuotaService,
    config: ConfigService,
  ) {
    // OpenAI rechaza cualquier archivo de más de 25MB — el propio límite de
    // su API, no uno inventado acá. Se deja el default un poco por debajo
    // (24) para dejar margen al overhead del multipart.
    this.maxUploadSizeMb = Number(config.get<string>('MAX_MEDIA_UPLOAD_SIZE_MB') ?? 24);
    // Mismo límite que la traducción de documentos: una transcripción muy
    // larga se traduce con el mismo pipeline y tiene el mismo riesgo de
    // fragmentos gigantes si no se pone techo.
    this.maxTranslationChars = Number(config.get<string>('MAX_TRANSLATION_CHARS') ?? 30000);
    this.liveSessionQuotaUnits = Number(config.get<string>('LIVE_SESSION_QUOTA_UNITS') ?? 10);
    this.liveMaxMinutes = Number(config.get<string>('LIVE_MAX_MINUTES') ?? 30);
  }

  /**
   * Abre una sesión de traducción en vivo: devuelve un token efímero para que
   * el NAVEGADOR se conecte directo a OpenAI por WebRTC (el audio no pasa por
   * este servidor, y la API key nunca sale de aquí). Se cobra una cantidad
   * fija de cupo por sesión — el gasto real de OpenAI es por minuto de audio,
   * y el frontend corta la sesión al llegar a su duración máxima.
   */
  async createLiveSession(userId: string): Promise<{ clientSecret: string; maxMinutes: number }> {
    await this.quotaService.consume(userId, this.liveSessionQuotaUnits, 'traducción en vivo');
    const clientSecret = await this.openAiService.createTranslationClientSecret(userId, 'es');
    return { clientSecret, maxMinutes: this.liveMaxMinutes };
  }

  validateExtension(fileName: string): string {
    const extension = getExtension(fileName);
    if (!ALLOWED_EXTENSIONS.has(extension)) {
      throw new BadRequestException(
        `Tipo de archivo no permitido (.${extension || '?'}). Solo se aceptan: ${[...ALLOWED_EXTENSIONS].join(', ')}. ` +
          '(.mov no está soportado — conviértelo a .mp4 antes de subirlo.)',
      );
    }
    return extension;
  }

  assertWithinSizeLimit(sizeBytes: number): void {
    const maxBytes = this.maxUploadSizeMb * 1024 * 1024;
    if (sizeBytes > maxBytes) {
      throw new BadRequestException(
        `El archivo supera el límite de ${this.maxUploadSizeMb}MB (límite duro de la API de ` +
          'transcripción: 25MB). Recorta el video o bájale la calidad antes de subirlo.',
      );
    }
  }

  /**
   * Transcribe un video/audio y traduce la transcripción al español,
   * reutilizando el mismo pipeline de traducción que los documentos
   * (clasificación de registro + fragmentos en paralelo con el mismo tono).
   *
   * El cupo se cobra en DOS pasos, no en uno solo como la traducción de
   * documentos: la llamada a Whisper (1) se cobra ANTES de transcribir, y la
   * traducción (fragmentos + 1) se cobra DESPUÉS, porque su costo depende de
   * cuánto texto salió de la transcripción — no se sabe hasta que Whisper ya
   * corrió. Si el usuario se queda sin cupo justo en el segundo paso, la
   * transcripción (que sí costó dinero en OpenAI) ya se hizo; no hay forma
   * de reservar los dos costos de una sola vez porque son secuenciales.
   */
  async transcribeAndTranslate(
    userId: string,
    originalName: string,
    buffer: Buffer,
    mimeType: string,
  ): Promise<TranslationResult> {
    this.validateExtension(originalName);

    await this.quotaService.consume(userId, 1, `transcripción de ${originalName}`);

    this.logger.log(`Transcribiendo "${originalName}"...`);
    const transcript = await this.openAiService.transcribe(buffer, originalName, mimeType);

    if (!transcript) {
      throw new BadRequestException(
        'No se detectó voz en el archivo (¿el video no tiene audio, o está en silencio?).',
      );
    }

    if (transcript.length > this.maxTranslationChars) {
      throw new BadRequestException(
        `La transcripción tiene ${transcript.length.toLocaleString('es-CO')} caracteres y el ` +
          `límite de traducción es ${this.maxTranslationChars.toLocaleString('es-CO')}. ` +
          'Usa un video más corto e inténtalo de nuevo.',
      );
    }

    const chunkCountEstimate = splitIntoChunks(transcript, CHUNK_TARGET_CHARS).length;
    await this.quotaService.consume(
      userId,
      chunkCountEstimate + 1,
      `traducción de la transcripción de ${originalName}`,
    );

    this.logger.log(
      `Transcripción de "${originalName}": ${transcript.length} caracteres, traduciendo en ${chunkCountEstimate} fragmento(s) + 1 clasificación`,
    );

    const { translatedText, chunkCount } = await this.translationService.translateText(transcript);

    return {
      fileName: originalName,
      translatedFileName: toTranscriptFileName(originalName),
      mimeType: 'text/plain',
      fileBase64: Buffer.from(translatedText, 'utf-8').toString('base64'),
      translatedText,
      sourceChars: transcript.length,
      chunks: chunkCount,
    };
  }
}
