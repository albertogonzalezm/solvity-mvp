import { HttpException, HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../redis/redis.module';

/**
 * La clave del cupo se guarda por día calendario. Con 36h de TTL, la del día
 * anterior se borra sola sin riesgo de tumbar la del día en curso.
 */
const KEY_TTL_SECONDS = 36 * 60 * 60;

/**
 * Cupo diario de llamadas al modelo por usuario. El throttler de @nestjs/throttler
 * frena las ráfagas (muchas requests en un minuto), pero no pone techo al gasto:
 * 20 mensajes por minuto son casi 29.000 al día. Esto es lo que sí lo pone.
 */
@Injectable()
export class QuotaService {
  private readonly logger = new Logger(QuotaService.name);
  private readonly dailyLimit: number;

  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    config: ConfigService,
  ) {
    this.dailyLimit = Number(config.get<string>('DAILY_AI_CALL_LIMIT') ?? 100);

    if (this.dailyLimit <= 0) {
      this.logger.warn(
        'DAILY_AI_CALL_LIMIT es 0 o menos: el cupo diario por usuario queda DESACTIVADO.',
      );
    }
  }

  /**
   * Reserva `units` llamadas al modelo del cupo del usuario, o lanza 429.
   * Una traducción de 4 fragmentos consume 5 (los fragmentos + 1 llamada de
   * clasificación de registro, que se hace una sola vez por documento); un
   * mensaje de chat consume 1.
   *
   * Incrementa primero y devuelve lo reservado si se pasó del cupo, para que
   * dos requests simultáneas no puedan colarse las dos por encima del límite.
   */
  async consume(userId: string, units: number, label: string): Promise<void> {
    if (this.dailyLimit <= 0) return;

    const key = this.keyFor(userId);
    const used = await this.redis.incrby(key, units);

    // Primera llamada del día para este usuario: ponle fecha de vencimiento.
    if (used === units) {
      await this.redis.expire(key, KEY_TTL_SECONDS);
    }

    if (used > this.dailyLimit) {
      await this.redis.decrby(key, units);
      this.logger.warn(
        `Usuario ${userId} alcanzó el cupo diario en "${label}" (pedía ${units} llamada(s)).`,
      );
      throw new HttpException(
        `Alcanzaste el límite de ${this.dailyLimit} llamadas al modelo por día. ` +
          'Se renueva mañana.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private keyFor(userId: string): string {
    // 'en-CA' da el formato AAAA-MM-DD, y el timeZone evita que el cupo se
    // reinicie a las 7pm de Colombia por estar el servidor en UTC.
    const day = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
    return `quota:ai:${userId}:${day}`;
  }
}
