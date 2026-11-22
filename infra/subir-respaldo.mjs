// Sube un respaldo a un almacenamiento compatible con S3 (Cloudflare R2,
// Backblaze B2, Spaces…). Lo llama backup-db.sh; no se usa a mano.
//
//   node infra/subir-respaldo.mjs /home/solvity/backups/solvity-XXXX.sql.gz
//
// Lee BACKUP_S3_ENDPOINT, BACKUP_S3_REGION, BACKUP_S3_BUCKET, BACKUP_S3_KEY y
// BACKUP_S3_SECRET del entorno. Reutiliza @aws-sdk/client-s3, que el backend
// ya tiene instalado, para no agregar otra herramienta al servidor.
//
// Por qué existe: el respaldo que queda en el Droplet se pierde con el
// Droplet. Por eso conviene que este destino sea de OTRO proveedor: si la
// cuenta de DigitalOcean se cae, Spaces también.

import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';

const require = createRequire(new URL('../backend/package.json', import.meta.url));
const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');

const archivo = process.argv[2];
const e = process.env;
if (!archivo) {
  console.error('Uso: node infra/subir-respaldo.mjs <archivo>');
  process.exit(1);
}

const cliente = new S3Client({
  endpoint: e.BACKUP_S3_ENDPOINT,
  region: e.BACKUP_S3_REGION || 'auto',
  credentials: { accessKeyId: e.BACKUP_S3_KEY, secretAccessKey: e.BACKUP_S3_SECRET },
});

await cliente.send(
  new PutObjectCommand({
    Bucket: e.BACKUP_S3_BUCKET,
    Key: `respaldos/${basename(archivo)}`,
    Body: await readFile(archivo),
    ContentType: 'application/gzip',
  }),
);
console.log(`subido a ${e.BACKUP_S3_BUCKET}/respaldos/${basename(archivo)}`);
