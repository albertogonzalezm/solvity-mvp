import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import { DEFAULT_TIME_ZONE } from '../common/time';
import * as bcrypt from 'bcrypt';
import { User } from './user.entity';

const SALT_ROUNDS = 10;

// Forma "segura" del usuario para devolver en respuestas de la API,
// nunca incluye passwordHash.
export interface PublicUser {
  id: string;
  email: string;
  fullName?: string;
  emailVerified: boolean;
  onboardingCompleted: boolean;
  occupation: string | null;
  goals: string | null;
  workSchedule: string | null;
  /** Zona horaria IANA de la persona (America/Bogota si aún no la ha indicado). */
  timeZone: string;
  isAdmin: boolean;
}

export interface ProfileInput {
  occupation: string;
  goals: string;
  workSchedule: string;
  timeZone: string;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepo: Repository<User>,
    config: ConfigService,
  ) {
    this.adminEmails = (config.get<string>('ADMIN_EMAILS') ?? '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
  }

  private readonly adminEmails: string[];

  async findByEmail(email: string): Promise<User | null> {
    return this.usersRepo.findOne({ where: { email: email.toLowerCase() } });
  }

  async findById(id: string): Promise<User | null> {
    return this.usersRepo.findOne({ where: { id } });
  }

  async create(email: string, password: string, fullName?: string, termsAccepted = false): Promise<User> {
    const existing = await this.findByEmail(email);
    if (existing) {
      throw new ConflictException('Ya existe una cuenta con ese correo.');
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const user = this.usersRepo.create({
      email: email.toLowerCase(),
      passwordHash,
      fullName,
      termsAcceptedAt: termsAccepted ? new Date() : null,
    });
    return this.usersRepo.save(user);
  }

  async validatePassword(user: User, password: string): Promise<boolean> {
    return bcrypt.compare(password, user.passwordHash);
  }

  async updateProfile(id: string, profile: ProfileInput): Promise<User> {
    await this.usersRepo.update(id, {
      occupation: profile.occupation.trim(),
      goals: profile.goals.trim(),
      workSchedule: profile.workSchedule.trim(),
      timeZone: profile.timeZone,
      onboardingCompletedAt: new Date(),
    });
    return (await this.findById(id))!;
  }

  async markEmailVerified(id: string): Promise<void> {
    await this.usersRepo
      .createQueryBuilder()
      .update(User)
      .set({ emailVerifiedAt: () => 'now()' })
      .where('id = :id AND email_verified_at IS NULL', { id })
      .execute();
  }

  async setPassword(id: string, password: string): Promise<void> {
    await this.usersRepo.update(id, { passwordHash: await bcrypt.hash(password, SALT_ROUNDS) });
  }

  /** Marca actividad, escribiendo a lo sumo una vez cada 10 minutos por usuario. */
  async touch(id: string): Promise<void> {
    await this.usersRepo
      .createQueryBuilder()
      .update(User)
      .set({ lastSeenAt: () => 'now()' })
      .where("id = :id AND (last_seen_at IS NULL OR last_seen_at < now() - interval '10 minutes')", { id })
      .execute();
  }

  toPublic(user: User): PublicUser {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      emailVerified: user.emailVerifiedAt != null,
      onboardingCompleted: user.onboardingCompletedAt != null,
      occupation: user.occupation,
      goals: user.goals,
      workSchedule: user.workSchedule,
      timeZone: user.timeZone ?? DEFAULT_TIME_ZONE,
      isAdmin: this.adminEmails.includes(user.email.toLowerCase()),
    };
  }
}
