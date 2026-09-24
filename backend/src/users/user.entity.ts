import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column()
  email: string;

  // Nunca se expone en respuestas de la API (ver UsersService.toPublic)
  @Column()
  passwordHash: string;

  @Column({ nullable: true })
  fullName?: string;

  @CreateDateColumn()
  createdAt: Date;

  /** Aceptación de Términos y Política de datos (Ley 1581 de 2012). Null en cuentas anteriores a este requisito. */
  @Column({ name: 'terms_accepted_at', type: 'timestamptz', nullable: true })
  termsAcceptedAt: Date | null;

  /** Correo confirmado con el enlace enviado al registrarse. Las cuentas anteriores a este requisito quedaron verificadas. */
  @Column({ name: 'email_verified_at', type: 'timestamptz', nullable: true })
  emailVerifiedAt: Date | null;

  // Perfil del onboarding: se incluye en el system prompt como contexto.
  @Column({ type: 'varchar', length: 200, nullable: true })
  occupation: string | null;

  @Column({ type: 'text', nullable: true })
  goals: string | null;

  @Column({ name: 'work_schedule', type: 'varchar', length: 200, nullable: true })
  workSchedule: string | null;

  @Column({ name: 'time_zone', type: 'varchar', length: 64, nullable: true })
  timeZone: string | null;

  @Column({ name: 'onboarding_completed_at', type: 'timestamptz', nullable: true })
  onboardingCompletedAt: Date | null;

  /** Última actividad autenticada (se actualiza como mucho cada 10 min). Base de "usuarios activos". */
  @Column({ name: 'last_seen_at', type: 'timestamptz', nullable: true })
  lastSeenAt: Date | null;
}
