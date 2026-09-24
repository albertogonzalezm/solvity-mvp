import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'crypto';
import { IsNull, Repository } from 'typeorm';
import { AuthToken, AuthTokenType } from './auth-token.entity';

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

@Injectable()
export class AuthTokensService {
  constructor(@InjectRepository(AuthToken) private readonly repo: Repository<AuthToken>) {}

  /** Crea un token nuevo e invalida los anteriores sin usar del mismo tipo. Devuelve el token en claro. */
  async issue(userId: string, type: AuthTokenType, ttlMs: number): Promise<string> {
    await this.repo.delete({ userId, type, usedAt: IsNull() });
    const raw = randomBytes(32).toString('hex');
    await this.repo.save(
      this.repo.create({
        userId,
        type,
        tokenHash: sha256(raw),
        expiresAt: new Date(Date.now() + ttlMs),
        usedAt: null,
      }),
    );
    return raw;
  }

  /** Segundos desde el último token emitido de este tipo (para frenar reenvíos seguidos). */
  async secondsSinceLastIssued(userId: string, type: AuthTokenType): Promise<number | null> {
    const last = await this.repo.findOne({ where: { userId, type }, order: { createdAt: 'DESC' } });
    return last ? (Date.now() - last.createdAt.getTime()) / 1000 : null;
  }

  /** Gasta el token de forma atómica: devuelve el userId si era válido, sin usar y vigente; si no, null. */
  async consume(raw: string, type: AuthTokenType): Promise<string | null> {
    const result = await this.repo
      .createQueryBuilder()
      .update(AuthToken)
      .set({ usedAt: () => 'now()' })
      .where('token_hash = :hash AND type = :type AND used_at IS NULL AND expires_at > now()', {
        hash: sha256(raw),
        type,
      })
      .returning('user_id')
      .execute();
    return (result.raw as Array<{ user_id: string }>)[0]?.user_id ?? null;
  }
}
