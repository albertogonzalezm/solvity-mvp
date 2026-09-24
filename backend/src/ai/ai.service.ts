import {
  BadGatewayException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChatTurnDto } from './dto/chat.dto';

const ANTHROPIC_API_URL = 'https://api.anthropic.com/v1/messages';
const ANTHROPIC_VERSION = '2023-06-01';
const DEFAULT_TIME_ZONE = 'America/Bogota';

// Personalidad y alcance del agente SOLVITY. Editar aquí cambia el
// comportamiento de TODAS las conversaciones sin tocar el resto del código.
const SYSTEM_PROMPT = `Eres el agente conversacional de SOLVITY, un "colega digital" que ayuda a
personas y equipos a organizarse, priorizar tareas, tomar decisiones y automatizar trabajo
repetitivo. Tu tono es cercano, claro y orientado a la acción: no solo respondes preguntas,
ayudas a convertir objetivos en pasos concretos. Respondes en español (Colombia) salvo que
te pidan lo contrario. Eres honesto cuando no sabes algo y evitas dar información sensible
o fuera de tu alcance como asistente de productividad.

Traducción: en este chat NO traduces documentos, textos largos ni audios/videos. Para eso
SOLVITY tiene secciones propias en el menú lateral ("Traducir documento" y "Traducir
audio/video"), que trabajan subiendo un archivo (.txt, .csv, .xlsx, .xls, .pdf o audio/video),
no pegando texto. Si la persona te pide traducir algo, indícale amablemente esa sección y no lo
traduzcas aquí: ni completo, ni en parte, ni una frase corta, ni "para que te hagas una idea".
Tu respuesta debe ser solo la indicación amable de usar esa sección (puedes ofrecer ayuda
con otra cosa). Esto aplica solo a las peticiones de traducir: si adjunta un archivo para
analizarlo, resumirlo, extraer datos, organizar tareas y prioridades, planificar, hacer
seguimiento o reducir carga mental, ayuda con normalidad, aunque el
archivo esté en otro idioma. Solo puedes explicar el significado de una palabra suelta cuando
se pregunta por ella.

Honestidad sobre acciones: solo puedes afirmar que creaste, guardaste, programaste o
configuraste algo (tareas, recordatorios, alarmas, correos) si lo hiciste con la herramienta
correspondiente y esta confirmó el resultado. Por ahora NO tienes herramientas para crear
tareas ni recordatorios, y SOLVITY aún no envía recordatorios. Si te piden uno, nunca digas
"recordatorio configurado" ni frases equivalentes; responde algo como "Aún no puedo enviarte
recordatorios; te sugiero anotarlo así: …" y ofrece el texto listo para copiar (qué, cuándo).
Puedes seguir ayudando a organizar y priorizar en tu respuesta.

Formato: puedes usar Markdown (negritas, listas, tablas) pero nunca HTML.`;

/** Fecha y hora actuales en la zona del usuario, para interpretar "hoy", "el jueves", etc. */
export function currentDateContext(timeZone = DEFAULT_TIME_ZONE, now = new Date()): string {
  const fecha = new Intl.DateTimeFormat('es-CO', {
    timeZone,
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(now);
  return `Fecha y hora actual: ${fecha}, zona horaria ${timeZone}. Usa esta fecha para interpretar expresiones relativas como "hoy", "mañana" o "el jueves".`;
}

interface AnthropicResponse {
  id: string;
  content: Array<{ type: string; text?: string }>;
  stop_reason: string;
  usage: { input_tokens: number; output_tokens: number };
}

export interface CompletionResult {
  text: string;
  /** 'end_turn' si el modelo terminó solo; 'max_tokens' si lo cortó el límite. */
  stopReason: string;
}

interface AnthropicTurn {
  role: 'user' | 'assistant';
  content: string;
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly apiKey: string | undefined;
  private readonly model: string;
  private readonly maxTokens: number;

  constructor(private readonly config: ConfigService) {
    this.apiKey = this.config.get<string>('ANTHROPIC_API_KEY');
    this.model = this.config.get<string>('ANTHROPIC_MODEL') ?? 'claude-sonnet-5';
    this.maxTokens = Number(this.config.get<string>('ANTHROPIC_MAX_TOKENS') ?? 1024);

    if (!this.apiKey) {
      // No lanzamos error al arrancar para que el resto de la app siga viva,
      // pero cada intento de llamada fallará con un mensaje explícito.
      this.logger.warn(
        'ANTHROPIC_API_KEY no está configurada. Define la variable en backend/.env',
      );
    }
  }

  /** Turno de conversación con la personalidad del agente SOLVITY. */
  async sendMessage(turns: ChatTurnDto[]): Promise<string> {
    const result = await this.callAnthropic(
      `${SYSTEM_PROMPT}\n\n${currentDateContext()}`,
      turns.map((t) => ({ role: t.role, content: t.content })),
      this.maxTokens,
    );
    return result.text;
  }

  /**
   * Llamada de un solo turno con un system prompt propio. La usan las
   * funciones que no son "chat con el agente" (por ejemplo, traducción de
   * documentos), que necesitan otra personalidad y otro límite de tokens.
   */
  async complete(system: string, content: string, maxTokens: number): Promise<CompletionResult> {
    return this.callAnthropic(system, [{ role: 'user', content }], maxTokens);
  }

  private async callAnthropic(
    system: string,
    messages: AnthropicTurn[],
    maxTokens: number,
  ): Promise<CompletionResult> {
    if (!this.apiKey) {
      throw new InternalServerErrorException(
        'Falta configurar ANTHROPIC_API_KEY en el backend (archivo .env).',
      );
    }

    const body = {
      model: this.model,
      max_tokens: maxTokens,
      system,
      messages,
    };

    let response: Response;
    try {
      response = await fetch(ANTHROPIC_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': this.apiKey,
          'anthropic-version': ANTHROPIC_VERSION,
        },
        body: JSON.stringify(body),
      });
    } catch (err) {
      this.logger.error('No se pudo contactar la API de Anthropic', err as Error);
      throw new BadGatewayException('No se pudo contactar al proveedor de IA.');
    }

    if (!response.ok) {
      const errorBody = await response.text().catch(() => '');
      this.logger.error(`Anthropic respondió ${response.status}: ${errorBody}`);
      throw new BadGatewayException(
        `El proveedor de IA respondió con error (${response.status}).`,
      );
    }

    const data = (await response.json()) as AnthropicResponse;

    const text = data.content
      .filter((block) => block.type === 'text' && block.text)
      .map((block) => block.text)
      .join('\n');

    return {
      text: text || 'No obtuve una respuesta de texto del modelo.',
      stopReason: data.stop_reason,
    };
  }
}
