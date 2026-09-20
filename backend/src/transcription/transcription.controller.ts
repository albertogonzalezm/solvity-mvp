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
import { PublicUser } from '../users/users.service';
import { TranscriptionService } from './transcription.service';

@UseGuards(JwtAuthGuard, ThrottlerGuard)
@Controller('transcribe')
export class TranscriptionController {
  constructor(private readonly transcriptionService: TranscriptionService) {}

  // POST /api/transcribe/live/session — token efímero para traducir en vivo
  // desde el navegador (WebRTC directo a OpenAI, ver createLiveSession).
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  @Post('live/session')
  createLiveSession(@Req() req: { user: PublicUser }) {
    return this.transcriptionService.createLiveSession(req.user.id);
  }

  // POST /api/transcribe (multipart/form-data, campo 'file')
  // Transcribe un video/audio con Whisper (OpenAI) y traduce la
  // transcripción al español reutilizando el pipeline de traducción de
  // documentos. Devuelve un .txt — el archivo original NO se guarda en
  // ningún lado, ni en Spaces ni en OpenAI (la API de transcripción no
  // retiene el archivo).
  //
  // Límite bajo a propósito: cada video son dos llamadas a proveedores de
  // IA distintos (Whisper + Claude) y potencialmente varios megabytes de
  // subida.
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post()
  @UseInterceptors(FileInterceptor('file'))
  async transcribe(@UploadedFile() file: Express.Multer.File, @Req() req: { user: PublicUser }) {
    if (!file) {
      throw new BadRequestException('No se recibió ningún archivo.');
    }

    this.transcriptionService.assertWithinSizeLimit(file.size);

    return this.transcriptionService.transcribeAndTranslate(
      req.user.id,
      file.originalname,
      file.buffer,
      file.mimetype,
    );
  }
}
