import { BadGatewayException, BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiService } from '../ai/ai.service';
import { CONTENT_TYPES } from '../files/text-extraction';
import { FilesService } from '../files/files.service';
import { QuotaService } from '../quota/quota.service';
import { splitIntoChunks } from './chunking';
import { rebuildWorkbook } from './workbook-rebuild';

/**
 * Personalidad para traducir: nada de conversación, solo el texto traducido.
 * Cada fragmento se traduce por separado, así que el prompt tiene que dejar
 * claro que NO debe agregar introducciones ni cierres.
 */
const TRANSLATION_SYSTEM_PROMPT = `Eres un traductor profesional. Traduces al español (variante neutra
de Latinoamérica) el texto que recibes, que es un fragmento de un documento más grande.

Reglas estrictas:
- Responde ÚNICAMENTE con la traducción. Sin saludos, sin explicaciones, sin comentarios,
  sin decir "aquí está la traducción", sin envolver el resultado en bloques de código.
- Conserva la estructura original: saltos de línea, párrafos, listas, viñetas, numeración,
  encabezados y las columnas separadas por comas de las tablas o CSV.
- Las líneas con el formato "--- Hoja: <nombre> ---" son marcadores de estructura de un
  documento de hoja de cálculo, NO texto del documento: cópialas exactamente igual, sin
  traducir el nombre ni cambiar un solo carácter (ni espacios, ni guiones).
- No resumas, no expandas y no omitas nada. Traduce todo el fragmento.
- Deja sin traducir los nombres propios, marcas, direcciones de correo, URLs, códigos y
  fragmentos de código fuente.
- Si un tramo ya está en español, devuélvelo tal cual.`;

/** Tamaño objetivo de cada fragmento enviado al modelo (en caracteres). */
const CHUNK_TARGET_CHARS = 8000;

/**
 * Techo de salida por fragmento. Traducir al español suele alargar el texto
 * ~20%, así que 8192 tokens sobran para 8000 caracteres de entrada.
 */
const TRANSLATION_MAX_TOKENS = 8192;

export interface TranslationResult {
  /** Nombre del archivo original, tal como lo subió la persona. */
  fileName: string;
  /** Nombre sugerido para descargar el resultado, en el MISMO formato del original. */
  translatedFileName: string;
  /** MIME type del archivo de descarga (fileBase64). */
  mimeType: string;
  /** El archivo traducido, en el formato original, codificado en base64. */
  fileBase64: string;
  /**
   * Texto traducido plano, para la previsualización en pantalla. Siempre es
   * texto/CSV incluso cuando el archivo de descarga es binario (.xlsx/.xls).
   */
  translatedText: string;
  sourceChars: number;
  /** Cuántas llamadas al modelo hicieron falta. Útil para explicar el costo. */
  chunks: number;
}

function toTranslatedFileName(originalName: string, outputExtension: string): string {
  const withoutExtension = originalName.replace(/\.[^.]+$/, '');
  return `${withoutExtension || 'documento'}.es.${outputExtension}`;
}

@Injectable()
export class TranslationService {
  private readonly logger = new Logger(TranslationService.name);
  private readonly maxTranslationChars: number;

  constructor(
    private readonly aiService: AiService,
    private readonly filesService: FilesService,
    private readonly quotaService: QuotaService,
    config: ConfigService,
  ) {
    this.maxTranslationChars = Number(config.get<string>('MAX_TRANSLATION_CHARS') ?? 30000);
  }

  async translateDocument(
    userId: string,
    originalName: string,
    buffer: Buffer,
  ): Promise<TranslationResult> {
    // Ya valida la extensión (lanza si no está permitida) — se reutiliza acá
    // para saber en qué formato hay que reconstruir el archivo de salida.
    const extension = this.filesService.validateExtension(originalName);
    const text = await this.filesService.extractFullText(originalName, buffer);

    if (!text) {
      throw new BadRequestException(
        'El documento no tiene texto que se pueda extraer (¿es un PDF escaneado como imagen?).',
      );
    }

    // No recortamos en silencio: si el documento no cabe, se dice por qué.
    if (text.length > this.maxTranslationChars) {
      throw new BadRequestException(
        `El documento tiene ${text.length.toLocaleString('es-CO')} caracteres y el límite de ` +
          `traducción es ${this.maxTranslationChars.toLocaleString('es-CO')} ` +
          '(unas 15 páginas). Divídelo en partes más pequeñas e inténtalo de nuevo.',
      );
    }

    const chunks = splitIntoChunks(text, CHUNK_TARGET_CHARS);

    // Un fragmento = una llamada al modelo. Se cobran todas de una vez, antes
    // de gastar nada, para que un documento largo no se traduzca a medias
    // cuando el usuario está cerca del tope de su cupo.
    await this.quotaService.consume(userId, chunks.length, `traducción de ${originalName}`);

    this.logger.log(`Traduciendo "${originalName}": ${text.length} caracteres en ${chunks.length} fragmento(s)`);

    // Los fragmentos son independientes, así que van en paralelo. Con el
    // límite de caracteres de arriba son máximo 4 llamadas simultáneas.
    const translated = await Promise.all(chunks.map((chunk, i) => this.translateChunk(chunk, i)));
    const translatedText = translated.join('\n\n');

    const { bytes, mimeType, outputExtension } = this.buildOutputFile(extension, translatedText);

    return {
      fileName: originalName,
      translatedFileName: toTranslatedFileName(originalName, outputExtension),
      mimeType,
      fileBase64: bytes.toString('base64'),
      translatedText,
      sourceChars: text.length,
      chunks: chunks.length,
    };
  }

  /**
   * Arma el archivo de descarga. Para la mayoría de formatos, en el MISMO
   * formato del original:
   *
   * - .txt / .csv: el texto traducido ya tiene la forma correcta, se manda
   *   tal cual.
   * - .xlsx / .xls: se reconstruye la hoja de cálculo a partir de los
   *   marcadores "--- Hoja: ... ---" que trae el texto traducido
   *   (workbook-rebuild.ts). El formato original (colores, fórmulas, fuentes)
   *   no sobrevive — ya se había perdido en la extracción, antes incluso de
   *   traducir.
   * - .pdf es la excepción: se entrega como .txt, no como PDF. Se intentó
   *   generar un PDF nuevo con el texto traducido (no hay forma de
   *   reconstruir el diseño original — pdf-parse solo extrae texto plano) y
   *   se encontró, con pruebas repetidas, que la librería usada para
   *   generarlo dejaba a pdf-parse incapaz de releer CUALQUIER PDF en el
   *   mismo proceso — incluidos los que suben las personas al chat. No es
   *   proporcional para esta función arriesgar una feature que ya
   *   funcionaba. Decisión: PDF se queda fuera del "mismo formato" por ahora.
   */
  private buildOutputFile(
    extension: string,
    translatedText: string,
  ): { bytes: Buffer; mimeType: string; outputExtension: string } {
    switch (extension) {
      case 'txt':
      case 'csv':
        return {
          bytes: Buffer.from(translatedText, 'utf-8'),
          mimeType: CONTENT_TYPES[extension],
          outputExtension: extension,
        };

      case 'xlsx':
      case 'xls':
        return {
          bytes: rebuildWorkbook(translatedText, extension),
          mimeType: CONTENT_TYPES[extension],
          outputExtension: extension,
        };

      case 'pdf':
        return {
          bytes: Buffer.from(translatedText, 'utf-8'),
          mimeType: CONTENT_TYPES.txt,
          outputExtension: 'txt',
        };

      default:
        // No debería pasar: filesService.validateExtension ya filtró antes.
        throw new BadRequestException(`Formato no soportado para traducir: .${extension}`);
    }
  }

  private async translateChunk(chunk: string, index: number): Promise<string> {
    const result = await this.aiService.complete(
      TRANSLATION_SYSTEM_PROMPT,
      chunk,
      TRANSLATION_MAX_TOKENS,
    );

    if (result.stopReason === 'max_tokens') {
      this.logger.error(`El fragmento ${index + 1} se cortó por límite de tokens.`);
      throw new BadGatewayException(
        'La traducción quedó incompleta porque un fragmento del documento fue demasiado largo. ' +
          'Intenta con un documento más corto.',
      );
    }

    return result.text.trim();
  }
}
