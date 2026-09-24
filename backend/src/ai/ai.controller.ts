import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AiService } from './ai.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ConversationsService } from '../conversations/conversations.service';
import { SendMessageDto } from '../conversations/dto/send-message.dto';
import { QuotaService } from '../quota/quota.service';
import { PublicUser } from '../users/users.service';

// JwtAuthGuard va primero para que el throttler ya tenga req.user y cuente
// por usuario en vez de por IP (detrás de un proxy, todos comparten IP).
@UseGuards(JwtAuthGuard, ThrottlerGuard)
@Controller('chat')
export class AiController {
  constructor(
    private readonly aiService: AiService,
    private readonly conversationsService: ConversationsService,
    private readonly quotaService: QuotaService,
  ) {}

  // POST /api/chat (requiere header Authorization: Bearer <token>)
  // Body: { conversationId: string, content: string }
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post()
  async chat(@Body() dto: SendMessageDto, @Req() req: { user: PublicUser }) {
    const userId = req.user.id;

    // Lanza 404 si la conversación no existe o ya expiró (48h)
    const existing = await this.conversationsService.get(userId, dto.conversationId);

    // Cada mensaje es una llamada al modelo. Se cobra antes de gastarla.
    await this.quotaService.consume(userId, 1, 'chat');

    const userTurn = { role: 'user' as const, content: dto.content };

    const reply = await this.aiService.sendMessage([...existing.messages, userTurn], req.user);

    const assistantTurn = { role: 'assistant' as const, content: reply };
    await this.conversationsService.appendTurns(userId, dto.conversationId, [
      userTurn,
      assistantTurn,
    ]);

    return { reply };
  }
}
