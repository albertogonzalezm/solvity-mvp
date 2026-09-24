import { BadRequestException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { MailService } from '../mail/mail.service';
import { UsersService, PublicUser } from '../users/users.service';
import { resetPasswordHtml, verifyEmailHtml } from './auth-emails';
import { AuthTokensService } from './auth-tokens.service';

const VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
const RESET_TTL_MS = 60 * 60 * 1000;
// Mínimo entre dos correos del mismo tipo para la misma cuenta.
const RESEND_COOLDOWN_SECONDS = 60;

export interface AuthResult {
  accessToken: string;
  user: PublicUser;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly appUrl: string;

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly tokens: AuthTokensService,
    private readonly mail: MailService,
    config: ConfigService,
  ) {
    // Base de los enlaces de los correos: APP_URL, o el primer origen del frontend.
    this.appUrl = (
      config.get<string>('APP_URL') ??
      config.get<string>('FRONTEND_ORIGIN')?.split(',')[0].trim() ??
      'http://localhost:5173'
    ).replace(/\/+$/, '');
  }

  async register(email: string, password: string, fullName?: string): Promise<AuthResult> {
    // El DTO ya exige acceptTerms === true; llegar aquí significa que se aceptaron.
    let user = await this.usersService.create(email, password, fullName, true);

    if (this.mail.isConfigured) {
      await this.sendVerificationEmail(user.id, user.email);
    } else {
      // Sin proveedor de correo (desarrollo) nadie podría verificar y quedaría bloqueado.
      this.logger.warn(`Sin RESEND_API_KEY: ${user.email} se marca como verificado sin enviar correo.`);
      await this.usersService.markEmailVerified(user.id);
      user = (await this.usersService.findById(user.id))!;
    }
    return this.buildAuthResult(user.id, this.usersService.toPublic(user));
  }

  async login(email: string, password: string): Promise<AuthResult> {
    const user = await this.usersService.findByEmail(email);
    if (!user) {
      throw new UnauthorizedException('Correo o contraseña incorrectos.');
    }

    const isValid = await this.usersService.validatePassword(user, password);
    if (!isValid) {
      throw new UnauthorizedException('Correo o contraseña incorrectos.');
    }

    return this.buildAuthResult(user.id, this.usersService.toPublic(user));
  }

  /** Envía (o reenvía) el enlace de verificación. Devuelve false si se frenó por el mínimo entre envíos. */
  async sendVerificationEmail(userId: string, email: string): Promise<boolean> {
    const since = await this.tokens.secondsSinceLastIssued(userId, 'verify_email');
    if (since !== null && since < RESEND_COOLDOWN_SECONDS) return false;
    const token = await this.tokens.issue(userId, 'verify_email', VERIFY_TTL_MS);
    try {
      await this.mail.send(email, 'Confirma tu correo en SOLVITY', verifyEmailHtml(`${this.appUrl}/verificar?token=${token}`));
    } catch (err) {
      this.logger.error(`No se pudo enviar la verificación a ${userId}: ${err}`);
    }
    return true;
  }

  async verifyEmail(token: string): Promise<void> {
    const userId = await this.tokens.consume(token, 'verify_email');
    if (!userId) throw new BadRequestException('El enlace no es válido o ya venció.');
    await this.usersService.markEmailVerified(userId);
  }

  /** Siempre responde igual, exista o no la cuenta, para no revelar qué correos están registrados. */
  async forgotPassword(email: string): Promise<void> {
    const user = await this.usersService.findByEmail(email);
    if (!user || !this.mail.isConfigured) return;
    const since = await this.tokens.secondsSinceLastIssued(user.id, 'reset_password');
    if (since !== null && since < RESEND_COOLDOWN_SECONDS) return;
    const token = await this.tokens.issue(user.id, 'reset_password', RESET_TTL_MS);
    try {
      await this.mail.send(user.email, 'Restablece tu contraseña de SOLVITY', resetPasswordHtml(`${this.appUrl}/restablecer?token=${token}`));
    } catch (err) {
      this.logger.error(`No se pudo enviar el restablecimiento a ${user.id}: ${err}`);
    }
  }

  async resetPassword(token: string, password: string): Promise<void> {
    const userId = await this.tokens.consume(token, 'reset_password');
    if (!userId) throw new BadRequestException('El enlace no es válido o ya venció.');
    await this.usersService.setPassword(userId, password);
    // Haber recibido el correo demuestra que el buzón es de la persona.
    await this.usersService.markEmailVerified(userId);
  }

  private buildAuthResult(userId: string, user: PublicUser): AuthResult {
    // 'sub' es el estándar JWT para el id del sujeto del token
    const accessToken = this.jwtService.sign({ sub: userId, email: user.email });
    return { accessToken, user };
  }
}
