import {
  BadRequestException,
  Controller,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { FilesService } from './files.service';
import { PublicUser } from '../users/users.service';

@UseGuards(JwtAuthGuard, ThrottlerGuard)
@Controller('files')
export class FilesController {
  constructor(private readonly filesService: FilesService) {}

  // POST /api/files/upload (multipart/form-data, campo 'file')
  // Devuelve el texto extraído (truncado si es muy largo) + una URL temporal
  // de descarga del archivo original guardado en Spaces.
  //
  // No consume cupo de IA (no llama al modelo), pero sí gasta almacenamiento
  // en Spaces y CPU extrayendo el texto, así que igual va limitado.
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  async upload(@UploadedFile() file: Express.Multer.File, @Req() req: { user: PublicUser }) {
    if (!file) {
      throw new BadRequestException('No se recibió ningún archivo.');
    }

    this.filesService.assertWithinSizeLimit(file.size);

    return this.filesService.processUpload(req.user.id, file.originalname, file.buffer);
  }
}
