import { Body, Controller, Get, Post, Put, Req, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { ProfileDto, RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { PublicUser, UsersService } from '../users/users.service';

// Estas rutas no tienen sesión todavía, así que el throttler cuenta por IP.
@UseGuards(ThrottlerGuard)
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly usersService: UsersService,
  ) {}

  // 5 cuentas por hora y por IP: sin esto, cualquiera puede crear usuarios en
  // masa y cada usuario nuevo trae su propio cupo diario de IA.
  @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
  @Post('register')
  async register(@Body() dto: RegisterDto) {
    return this.authService.register(dto.email, dto.password, dto.fullName);
  }

  // Freno de fuerza bruta contra contraseñas.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  async login(@Body() dto: LoginDto) {
    return this.authService.login(dto.email, dto.password);
  }

  // Endpoint de conveniencia para que el frontend valide la sesión al cargar
  @UseGuards(JwtAuthGuard)
  @Get('me')
  async me(@Req() req: { user: PublicUser }) {
    return req.user;
  }

  // Perfil del onboarding (ocupación, objetivos, horario y zona horaria).
  @UseGuards(JwtAuthGuard)
  @Put('profile')
  async updateProfile(@Req() req: { user: PublicUser }, @Body() dto: ProfileDto) {
    return this.usersService.toPublic(await this.usersService.updateProfile(req.user.id, dto));
  }
}
