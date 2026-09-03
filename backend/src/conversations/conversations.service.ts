import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../redis/redis.module';
import { Conversation, ConversationSummary, ConversationTurn } from './conversation.types';

const MAX_CONVERSATIONS_PER_USER = 5;

function conversationKey(userId: string, conversationId: string): string {
  return `conv:${userId}:${conversationId}`;
}

function indexKey(userId: string): string {
  // sorted set: member = conversationId, score = updatedAt (para ordenar por más reciente)
  return `conv-index:${userId}`;
}

@Injectable()
export class ConversationsService {
  private readonly ttlSeconds: number;

  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    config: ConfigService,
  ) {
    this.ttlSeconds = Number(config.get<string>('CONVERSATION_TTL_SECONDS') ?? 172800);
  }

  /** Lista las conversaciones vigentes del usuario, más recientes primero. */
  async list(userId: string): Promise<ConversationSummary[]> {
    const ids = await this.redis.zrevrange(indexKey(userId), 0, -1);
    if (ids.length === 0) return [];

    const keys = ids.map((id) => conversationKey(userId, id));
    const raw = await this.redis.mget(...keys);

    const summaries: ConversationSummary[] = [];
    const expiredIds: string[] = [];

    raw.forEach((value, i) => {
      if (!value) {
        // La conversación expiró (TTL cumplido) pero seguía en el índice; se limpia.
        expiredIds.push(ids[i]);
        return;
      }
      const conv = JSON.parse(value) as Conversation;
      summaries.push({
        id: conv.id,
        title: conv.title,
        createdAt: conv.createdAt,
        updatedAt: conv.updatedAt,
      });
    });

    if (expiredIds.length > 0) {
      await this.redis.zrem(indexKey(userId), ...expiredIds);
    }

    return summaries;
  }

  async get(userId: string, conversationId: string): Promise<Conversation> {
    const raw = await this.redis.get(conversationKey(userId, conversationId));
    if (!raw) {
      throw new NotFoundException(
        'Esta conversación no existe o ya expiró (se guardan por 48h).',
      );
    }
    return JSON.parse(raw) as Conversation;
  }

  async create(userId: string): Promise<Conversation> {
    const activeCount = (await this.list(userId)).length;
    if (activeCount >= MAX_CONVERSATIONS_PER_USER) {
      throw new BadRequestException(
        `Ya tienes ${MAX_CONVERSATIONS_PER_USER} conversaciones guardadas. Borra alguna antes de crear una nueva.`,
      );
    }

    const now = Date.now();
    const conversation: Conversation = {
      id: randomUUID(),
      title: 'Nueva conversación',
      messages: [],
      createdAt: now,
      updatedAt: now,
    };

    await this.persist(userId, conversation);
    return conversation;
  }

  async appendTurns(
    userId: string,
    conversationId: string,
    turns: ConversationTurn[],
  ): Promise<Conversation> {
    const conversation = await this.get(userId, conversationId);
    conversation.messages.push(...turns);
    conversation.updatedAt = Date.now();

    // Autotítulo: la primera vez que hay un mensaje de usuario, se usa como
    // título (recortado), para que la lista de conversaciones sea legible.
    if (conversation.title === 'Nueva conversación') {
      const firstUserTurn = turns.find((t) => t.role === 'user');
      if (firstUserTurn) {
        conversation.title =
          firstUserTurn.content.length > 40
            ? `${firstUserTurn.content.slice(0, 40)}…`
            : firstUserTurn.content;
      }
    }

    await this.persist(userId, conversation);
    return conversation;
  }

  async delete(userId: string, conversationId: string): Promise<void> {
    await this.redis.del(conversationKey(userId, conversationId));
    await this.redis.zrem(indexKey(userId), conversationId);
  }

  private async persist(userId: string, conversation: Conversation): Promise<void> {
    await this.redis.set(
      conversationKey(userId, conversation.id),
      JSON.stringify(conversation),
      'EX',
      this.ttlSeconds,
    );
    // El índice guarda referencias por 48h también; si nadie lo toca en ese
    // tiempo ya no importa (se limpia solo la próxima vez que se liste).
    await this.redis.zadd(indexKey(userId), conversation.updatedAt, conversation.id);
  }
}
