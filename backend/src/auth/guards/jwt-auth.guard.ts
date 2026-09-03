import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

// Uso: @UseGuards(JwtAuthGuard) sobre cualquier controller/endpoint que
// requiera un usuario autenticado. El usuario queda disponible en req.user.
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}
