import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { GetObjectCommand } from '@aws-sdk/client-s3';

@Injectable()
export class SpacesService {
  private readonly logger = new Logger(SpacesService.name);
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(private readonly config: ConfigService) {
    this.bucket = this.config.get<string>('DO_SPACES_BUCKET') ?? '';

    this.client = new S3Client({
      endpoint: this.config.get<string>('DO_SPACES_ENDPOINT'),
      region: this.config.get<string>('DO_SPACES_REGION') ?? 'us-east-1',
      credentials: {
        accessKeyId: this.config.get<string>('DO_SPACES_KEY') ?? '',
        secretAccessKey: this.config.get<string>('DO_SPACES_SECRET') ?? '',
      },
    });
  }

  /**
   * Sube el archivo a Spaces bajo el prefijo 'uploads/'. La expiración
   * automática a las 48h NO se hace aquí por código: se configura una
   * regla de "Lifecycle" en el panel de DigitalOcean sobre ese prefijo
   * (ver README). El objeto queda privado porque el bucket lo es: nadie puede
   * leerlo sin URL firmada. No se manda ACL a propósito: los buckets de Spaces
   * y de Cloudflare R2 ya son privados por defecto, y R2 no maneja ACL por
   * objeto, así que pedirla solo serviría para romper la subida allí.
   */
  async uploadObject(key: string, body: Buffer, contentType: string): Promise<void> {
    try {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
        }),
      );
    } catch (err) {
      this.logger.error(`Error subiendo a Spaces: ${(err as Error).message}`);
      throw err;
    }
  }

  /** URL temporal (1h) para que el usuario pueda descargar su archivo original. */
  async getSignedDownloadUrl(key: string): Promise<string> {
    const command = new GetObjectCommand({ Bucket: this.bucket, Key: key });
    return getSignedUrl(this.client, command, { expiresIn: 3600 });
  }
}
