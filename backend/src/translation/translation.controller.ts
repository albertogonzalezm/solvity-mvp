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
import { FilesService } from '../files/files.service';
import { PublicUser } from '../users/users.service';
import { TranslationService } from './translation.service';

@UseGuards(JwtAuthGuard, ThrottlerGuard)
@Controller('translate')
export class TranslationController {
  constructor(
    private readonly translationService: TranslationService,
    private readonly filesService: FilesService,
  ) {}

  // POST /api/translate (multipart/form-data, campo 'file')
  // Extrae el texto del documento, lo traduce al español y devuelve el
  // resultado como texto plano. El archivo original NO se guarda en Spaces:
  // la traducción se descarga desde el navegador.
  //
  // Límite bajo a propósito: un documento largo son varias llamadas al modelo
  // y varios segundos de CPU extrayendo el texto.
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post()
  @UseInterceptors(FileInterceptor('file'))
  async translate(@UploadedFile() file: Express.Multer.File, @Req() req: { user: PublicUser }) {
    if (!file) {
      throw new BadRequestException('No se recibió ningún archivo.');
    }

    this.filesService.assertWithinSizeLimit(file.size);

    return this.translationService.translateDocument(
      req.user.id,
      file.originalname,
      file.buffer,
    );
  }
}
