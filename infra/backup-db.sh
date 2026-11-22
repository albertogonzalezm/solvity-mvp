#!/usr/bin/env bash
#
# Respaldo de la base de datos de SOLVITY.
#
# Se instala como tarea nocturna del usuario `solvity`:
#   crontab -e
#   0 3 * * * /home/solvity/solvity-mvp/infra/backup-db.sh >> /home/solvity/backups/backup.log 2>&1
#
# Solo respalda PostgreSQL, que es lo único con datos que no se pueden
# reconstruir: los usuarios. Las conversaciones viven en Redis y expiran a las
# 48h de todos modos, así que respaldarlas no tendría sentido.

set -euo pipefail

DESTINO="/home/solvity/backups"
DIAS_A_CONSERVAR=7

# Lee DATABASE_URL del mismo archivo que usa el backend, para que no haya dos
# copias de la contraseña que se puedan desincronizar.
if [ -r /etc/solvity/backend.env ]; then
    DATABASE_URL="$(grep -E '^DATABASE_URL=' /etc/solvity/backend.env | cut -d= -f2-)"
else
    echo "No puedo leer /etc/solvity/backend.env" >&2
    exit 1
fi

mkdir -p "$DESTINO"
# Entra a $DESTINO explícitamente. Sin esto, el script hereda el directorio
# de trabajo de quien lo invoque — bajo cron eso es el home de solvity y no
# pasa nada, pero si alguna vez lo corres a mano con `sudo -u solvity` desde
# una carpeta que solvity no puede leer (ej. /root), el `find` de más abajo
# no logra "volver" a esa carpeta al terminar. Con `set -e` activo eso aborta
# el script en silencio: el respaldo ya se había hecho, pero el mensaje final
# de "OK" nunca se imprime, y parece que falló sin haber fallado. Verificado
# reproduciendo el problema y confirmando que este cd lo elimina.
cd "$DESTINO"
ARCHIVO="$DESTINO/solvity-$(date +%Y%m%d-%H%M%S).sql.gz"

# --no-owner permite restaurar en una base con otro usuario dueño, algo que
# importa si algún día hay que restaurar en un servidor nuevo.
pg_dump --no-owner "$DATABASE_URL" | gzip > "$ARCHIVO"

# Un respaldo vacío es peor que ninguno, porque da falsa tranquilidad.
TAMANO=$(stat -c%s "$ARCHIVO")
if [ "$TAMANO" -lt 1000 ]; then
    echo "$(date -Is) ERROR: el respaldo salió de solo $TAMANO bytes" >&2
    exit 1
fi

find "$DESTINO" -name 'solvity-*.sql.gz' -mtime "+$DIAS_A_CONSERVAR" -delete

echo "$(date -Is) OK: $ARCHIVO ($TAMANO bytes)"

# ─── Copia fuera del servidor ────────────────────────────────────────────────
# Una copia que vive en el mismo Droplet se pierde con el Droplet (ya pasó una
# vez: DigitalOcean lo borró por falta de pago y con él todos los respaldos).
# Si BACKUP_S3_* están definidas en backend.env, cada respaldo se sube también
# a ese almacenamiento S3. Lo ideal es que sea de OTRO proveedor (Cloudflare
# R2, Backblaze B2): si la cuenta de DigitalOcean cae, Spaces cae con ella.
leer() { grep -E "^$1=" /etc/solvity/backend.env | cut -d= -f2- || true; }
export BACKUP_S3_ENDPOINT="$(leer BACKUP_S3_ENDPOINT)"
export BACKUP_S3_REGION="$(leer BACKUP_S3_REGION)"
export BACKUP_S3_BUCKET="$(leer BACKUP_S3_BUCKET)"
export BACKUP_S3_KEY="$(leer BACKUP_S3_KEY)"
export BACKUP_S3_SECRET="$(leer BACKUP_S3_SECRET)"
if [ -n "$BACKUP_S3_BUCKET" ] && [ -n "$BACKUP_S3_KEY" ]; then
    node "$(dirname "$(readlink -f "$0")")/subir-respaldo.mjs" "$ARCHIVO"
else
    echo "$(date -Is) AVISO: BACKUP_S3_* sin definir; el respaldo solo quedó en este servidor" >&2
fi
