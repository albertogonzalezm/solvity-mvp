import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { UsersService, PublicUser } from '../users/users.service';

export interface AuthResult {
  accessToken: string;
  user: PublicUser;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
  ) {}

  async register(email: string, password: string, fullName?: string): Promise<AuthResult> {
    // El DTO ya exige acceptTerms === true; llegar aquí significa que se aceptaron.
    const user = await this.usersService.create(email, password, fullName, true);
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

  private buildAuthResult(userId: string, user: PublicUser): AuthResult {
    // 'sub' es el estándar JWT para el id del sujeto del token
    const accessToken = this.jwtService.sign({ sub: userId, email: user.email });
    return { accessToken, user };
  }
}
