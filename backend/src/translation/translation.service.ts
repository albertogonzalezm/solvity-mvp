import { BadGatewayException, BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiService } from '../ai/ai.service';
import { CONTENT_TYPES } from '../files/text-extraction';
import { FilesService } from '../files/files.service';
import { QuotaService } from '../quota/quota.service';
import { splitIntoChunks } from './chunking';
import { rebuildWorkbook } from './workbook-rebuild';

/**
 * Clasifica, en una sola frase, qué tipo de texto es el documento (registro,
 * tono, audiencia). Se usa UNA vez por documento, no por fragmento: si cada
 * fragmento adivinara el registro por su cuenta, dos fragmentos en paralelo
 * del mismo documento podrían "sonar" distinto entre sí. La frase que
 * devuelve esto se le pasa a la traducción de TODOS los fragmentos, para que
 * el documento entero quede consistente.
 */
const CLASSIFICATION_SYSTEM_PROMPT = `Analizas un fragmento de un documento para describir, en UNA
sola frase breve (máximo 25 palabras), qué tipo de texto es, para qué audiencia está escrito y en
qué tono — para poder ajustar el registro de una traducción.

Ejemplos del tipo de respuesta esperada:
- "Artículo académico formal sobre biología, dirigido a especialistas."
- "Cuento infantil, tono cálido y sencillo, para niños de 6 a 9 años."
- "Manual técnico de instalación de software, tono neutro y preciso."
- "Correo informal entre colegas, tono cercano y coloquial."
- "Contrato legal, lenguaje formal y técnico."

Responde ÚNICAMENTE con esa frase, en español, sin comillas ni explicaciones adicionales.`;

/** Cuánto del documento se manda a clasificar. No hace falta más para inferir el registro. */
const CLASSIFICATION_SAMPLE_CHARS = 2000;
const CLASSIFICATION_MAX_TOKENS = 200;

/** Se usa si la clasificación falla — no debe tumbar la traducción completa por esto. */
const FALLBACK_REGISTER_DESCRIPTION = 'Registro neutro, sin indicaciones específicas de tono o audiencia.';

/**
 * Personalidad para traducir: nada de conversación, solo el texto traducido.
 * Cada fragmento se traduce por separado, así que el prompt tiene que dejar
 * claro que NO debe agregar introducciones ni cierres. Recibe la descripción
 * de registro (de CLASSIFICATION_SYSTEM_PROMPT) para que TODOS los
 * fragmentos traduzcan con el mismo tono, no cada uno por su cuenta.
 */
function buildTranslationSystemPrompt(registerDescription: string): string {
  return `Eres un traductor profesional. Traduces al español (variante neutra de Latinoamérica) el
texto que recibes, que es un fragmento de un documento más grande.

Tipo de documento (para ajustar el registro de la traducción): ${registerDescription}

Reglas estrictas:
- Ajusta el vocabulario, el tono y el nivel de formalidad de la traducción para que sea coherente
  con el tipo de documento de arriba. Por ejemplo: un texto académico debe sonar formal y preciso;
  un cuento infantil debe sonar simple, cálido y apropiado para niños; un manual técnico debe usar
  la terminología técnica correcta; una conversación informal debe sonar natural y cercana, no rígida.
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
- Si un tramo ya está en español, devuélvelo tal cual (pero ajusta igual el registro si hace falta).`;
}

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
  /** El texto traducido, para mostrar una vista previa sin tener que abrir el archivo. */
  translatedText: string;
  sourceChars: number;
  /** En cuántos fragmentos se dividió el documento para traducirlo. */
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

    const chunkCountEstimate = splitIntoChunks(text, CHUNK_TARGET_CHARS).length;

    // Una llamada de clasificación + un fragmento = una llamada al modelo
    // cada uno. Se cobran todas de una vez, antes de gastar nada, para que
    // un documento largo no se traduzca a medias cuando el usuario está
    // cerca del tope de su cupo.
    await this.quotaService.consume(
      userId,
      chunkCountEstimate + 1,
      `traducción de ${originalName}`,
    );

    this.logger.log(
      `Traduciendo "${originalName}": ${text.length} caracteres en ${chunkCountEstimate} fragmento(s) + 1 clasificación`,
    );

    const { translatedText, chunkCount } = await this.translateText(text);

    const { bytes, mimeType, outputExtension } = this.buildOutputFile(extension, translatedText);

    return {
      fileName: originalName,
      translatedFileName: toTranslatedFileName(originalName, outputExtension),
      mimeType,
      fileBase64: bytes.toString('base64'),
      translatedText,
      sourceChars: text.length,
      chunks: chunkCount,
    };
  }

  /**
   * Traduce un texto arbitrario al español: lo trocea, clasifica su registro
   * una sola vez (para que todos los fragmentos traduzcan con el mismo tono)
   * y traduce los fragmentos en paralelo. NO cobra cupo — eso lo hace quien
   * llama, porque el costo total que hay que reservar depende de qué más
   * haga esa llamada (ej. transcription.service.ts también cobra la llamada
   * a Whisper, aparte de esto).
   *
   * Es el mismo pipeline que usa `translateDocument`, extraído para que
   * `transcription.service.ts` (traducir la transcripción de un video) lo
   * reutilice sin duplicar la lógica de clasificación de registro.
   */
  async translateText(text: string): Promise<{ translatedText: string; chunkCount: number }> {
    const chunks = splitIntoChunks(text, CHUNK_TARGET_CHARS);
    const registerDescription = await this.classifyRegister(text);
    this.logger.log(`Registro detectado: ${registerDescription}`);

    // Los fragmentos son independientes entre sí — pero todos comparten la
    // MISMA descripción de registro, para que el texto completo quede
    // consistente en vez de que cada fragmento "adivine" el tono por su
    // cuenta. Con el límite de caracteres de la traducción de documentos son
    // máximo 4 llamadas simultáneas; una transcripción larga podría ser más.
    const translated = await Promise.all(
      chunks.map((chunk, i) => this.translateChunk(chunk, i, registerDescription)),
    );

    return { translatedText: translated.join('\n\n'), chunkCount: chunks.length };
  }

  /**
   * Una sola llamada corta, sobre una muestra del documento (no hace falta
   * mandarlo completo), para describir su registro y así traducir todos los
   * fragmentos con el mismo tono. Si falla por lo que sea, no tumba la
   * traducción entera — se seguía con un registro neutro.
   */
  private async classifyRegister(fullText: string): Promise<string> {
    const sample = fullText.slice(0, CLASSIFICATION_SAMPLE_CHARS);
    try {
      const result = await this.aiService.complete(
        CLASSIFICATION_SYSTEM_PROMPT,
        sample,
        CLASSIFICATION_MAX_TOKENS,
      );
      const description = result.text.trim();
      return description || FALLBACK_REGISTER_DESCRIPTION;
    } catch (err) {
      this.logger.warn(
        `No se pudo clasificar el registro del documento, se sigue con uno neutro: ${(err as Error).message}`,
      );
      return FALLBACK_REGISTER_DESCRIPTION;
    }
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

  private async translateChunk(
    chunk: string,
    index: number,
    registerDescription: string,
  ): Promise<string> {
    const result = await this.aiService.complete(
      buildTranslationSystemPrompt(registerDescription),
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
