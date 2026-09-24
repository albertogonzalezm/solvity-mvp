import { ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';

const ALLOW_UNVERIFIED = 'allowUnverified';

/** Marca una ruta como accesible con sesión aunque el correo aún no esté verificado. */
export const AllowUnverified = () => SetMetadata(ALLOW_UNVERIFIED, true);

// Uso: @UseGuards(JwtAuthGuard) sobre cualquier controller/endpoint que
// requiera un usuario autenticado. El usuario queda disponible en req.user.
// Además exige correo verificado, salvo en rutas con @AllowUnverified().
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const ok = (await super.canActivate(context)) as boolean;
    if (!ok) return false;

    const allow = this.reflector.getAllAndOverride<boolean>(ALLOW_UNVERIFIED, [
      context.getHandler(),
      context.getClass(),
    ]);
    const user = context.switchToHttp().getRequest().user;
    if (!allow && !user?.emailVerified) {
      throw new ForbiddenException({
        message: 'Confirma tu correo para usar SOLVITY. Revisa tu bandeja de entrada.',
        code: 'EMAIL_NOT_VERIFIED',
      });
    }
    return true;
  }
}
