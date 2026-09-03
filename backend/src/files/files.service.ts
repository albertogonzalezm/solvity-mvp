import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { SpacesService } from '../spaces/spaces.service';
import { extractText } from './text-extraction';

const ALLOWED_EXTENSIONS = new Set(['txt', 'csv', 'xlsx', 'xls', 'pdf']);

const CONTENT_TYPES: Record<string, string> = {
  txt: 'text/plain',
  csv: 'text/csv',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  pdf: 'application/pdf',
};

export interface UploadResult {
  fileName: string;
  extractedText: string;
  truncated: boolean;
  downloadUrl: string;
}

function getExtension(fileName: string): string {
  const parts = fileName.split('.');
  return parts.length > 1 ? parts.pop()!.toLowerCase() : '';
}

@Injectable()
export class FilesService {
  private readonly maxExtractedChars: number;
  private readonly maxUploadSizeMb: number;

  constructor(
    private readonly spacesService: SpacesService,
    config: ConfigService,
  ) {
    this.maxExtractedChars = Number(config.get<string>('MAX_EXTRACTED_CHARS') ?? 6000);
    this.maxUploadSizeMb = Number(config.get<string>('MAX_UPLOAD_SIZE_MB') ?? 8);
  }

  validateExtension(fileName: string): string {
    const extension = getExtension(fileName);
    if (!ALLOWED_EXTENSIONS.has(extension)) {
      throw new BadRequestException(
        `Tipo de archivo no permitido (.${extension || '?'}). Solo se aceptan: ${[...ALLOWED_EXTENSIONS].join(', ')}.`,
      );
    }
    return extension;
  }

  assertWithinSizeLimit(sizeBytes: number): void {
    if (sizeBytes > this.maxUploadSizeMb * 1024 * 1024) {
      throw new BadRequestException(`El archivo supera el límite de ${this.maxUploadSizeMb}MB.`);
    }
  }

  /**
   * Valida el tipo y devuelve TODO el texto del documento, sin recortar.
   * `processUpload` lo trunca después para el chat; la traducción necesita
   * el documento completo.
   */
  async extractFullText(originalName: string, buffer: Buffer): Promise<string> {
    const extension = this.validateExtension(originalName);

    let rawText: string;
    try {
      rawText = await extractText(buffer, extension);
    } catch (err) {
      throw new BadRequestException(
        `No se pudo leer el contenido del archivo: ${(err as Error).message}`,
      );
    }

    return rawText.trim();
  }

  async processUpload(
    userId: string,
    originalName: string,
    buffer: Buffer,
  ): Promise<UploadResult> {
    const extension = this.validateExtension(originalName);
    const trimmed = await this.extractFullText(originalName, buffer);
    const truncated = trimmed.length > this.maxExtractedChars;
    const extractedText = truncated ? trimmed.slice(0, this.maxExtractedChars) : trimmed;

    const key = `uploads/${userId}/${randomUUID()}-${originalName}`;
    await this.spacesService.uploadObject(key, buffer, CONTENT_TYPES[extension] ?? 'application/octet-stream');
    const downloadUrl = await this.spacesService.getSignedDownloadUrl(key);

    return { fileName: originalName, extractedText, truncated, downloadUrl };
  }
}
