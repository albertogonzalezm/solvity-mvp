import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

/**
 * Un turno de la conversación. 'role' indica quién habló:
 * - 'user': la persona usuaria
 * - 'assistant': respuestas previas del agente SOLVITY
 * El frontend reenvía el historial completo en cada request porque
 * este MVP es stateless (no persiste conversaciones en el backend todavía).
 */
export class ChatTurnDto {
  @IsIn(['user', 'assistant'])
  role: 'user' | 'assistant';

  @IsString()
  @MinLength(1)
  @MaxLength(8000)
  content: string;
}

export class ChatRequestDto {
  @IsArray()
  @ArrayMaxSize(50) // limita el historial que se reenvía por request
  @ValidateNested({ each: true })
  @Type(() => ChatTurnDto)
  messages: ChatTurnDto[];
}
