import { Controller, Delete, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ConversationsService } from './conversations.service';
import { PublicUser } from '../users/users.service';

// Sin @Throttle propio: estas rutas son baratas (solo Redis), les basta el
// límite general de 60/min por usuario definido en app.module.ts.
@UseGuards(JwtAuthGuard, ThrottlerGuard)
@Controller('conversations')
export class ConversationsController {
  constructor(private readonly conversationsService: ConversationsService) {}

  // GET /api/conversations -> lista (id, título, fechas) de hasta 5 conversaciones vigentes
  @Get()
  async list(@Req() req: { user: PublicUser }) {
    const conversations = await this.conversationsService.list(req.user.id);
    return { conversations };
  }

  // GET /api/conversations/:id -> mensajes completos de una conversación
  @Get(':id')
  async getOne(@Param('id') id: string, @Req() req: { user: PublicUser }) {
    return this.conversationsService.get(req.user.id, id);
  }

  // POST /api/conversations -> crea una conversación nueva (falla si ya hay 5)
  @Post()
  async create(@Req() req: { user: PublicUser }) {
    return this.conversationsService.create(req.user.id);
  }

  // DELETE /api/conversations/:id -> borra una conversación específica
  @Delete(':id')
  async remove(@Param('id') id: string, @Req() req: { user: PublicUser }) {
    await this.conversationsService.delete(req.user.id, id);
    return { deleted: true };
  }
}
