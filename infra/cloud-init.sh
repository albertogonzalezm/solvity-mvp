#!/usr/bin/env bash
#
# Script de arranque (user_data / cloud-init) para crear el servidor de
# SOLVITY de una sola vez, sin entrar por SSH.
#
# Se pasa como "user data" al crear el Droplet (por la API o en el panel:
# Advanced options → Add initialization scripts). Corre como root en el primer
# arranque. Su salida queda en /var/log/solvity-init.log.
#
# Antes de usarlo hay que reemplazar los dos marcadores:
#   __DOMINIO__     el dominio, ej. usesolvity.com (sin www)
#   __DEPLOY_KEY__  la llave PRIVADA de una deploy key de solo lectura del
#                   repositorio (la pública va en GitHub → Settings → Deploy
#                   keys). Si la pública todavía no está en GitHub, el script
#                   espera hasta una hora reintentando el clon.
#
# Lo que queda pendiente al terminar, porque son secretos que no deben pasar
# por aquí: poner ANTHROPIC_API_KEY y el resto de claves en
# /etc/solvity/backend.env, y luego correr `sudo solvity-terminar`, que
# reinicia el backend y pide el certificado HTTPS.

set -euo pipefail
exec > >(tee -a /var/log/solvity-init.log) 2>&1

DOMINIO="__DOMINIO__"
REPO="git@github.com:albertogonzalezm/solvity-mvp.git"
USUARIO="solvity"
CASA="/home/$USUARIO"
RAIZ="$CASA/solvity-mvp"
export DEBIAN_FRONTEND=noninteractive
export COREPACK_ENABLE_DOWNLOAD_PROMPT=0

echo "==> [init] $(date -Is) arrancando"

# En el primer arranque unattended-upgrades suele estar usando apt; sin esto,
# el apt-get de setup-servidor.sh fallaría al instante por el candado.
echo 'DPkg::Lock::Timeout "600";' > /etc/apt/apt.conf.d/90solvity-lock

# ─── 1. Usuario y deploy key ─────────────────────────────────────────────────
# El usuario se crea aquí, antes que setup-servidor.sh, porque el clon tiene
# que quedar a su nombre. setup-servidor.sh es idempotente y lo respeta.
id "$USUARIO" >/dev/null 2>&1 || adduser --disabled-password --gecos "" "$USUARIO"
install -d -o "$USUARIO" -g "$USUARIO" -m 700 "$CASA/.ssh"
cat > "$CASA/.ssh/id_ed25519" <<'LLAVE'
__DEPLOY_KEY__
LLAVE
chmod 600 "$CASA/.ssh/id_ed25519"
ssh-keyscan -t ed25519 github.com > "$CASA/.ssh/known_hosts" 2>/dev/null
chown -R "$USUARIO:$USUARIO" "$CASA/.ssh"

# ─── 2. Clonar (esperando a que la deploy key esté en GitHub) ────────────────
command -v git >/dev/null || apt-get install -y -qq git
for intento in $(seq 1 120); do
    if [ -d "$RAIZ/.git" ] || sudo -u "$USUARIO" git clone -q "$REPO" "$RAIZ"; then
        break
    fi
    [ "$intento" -eq 120 ] && { echo "!! [init] no pude clonar en 1 hora"; exit 1; }
    echo "    [init] el clon falló (¿falta la deploy key en GitHub?), reintento en 30s"
    sleep 30
done

# ─── 3. Paquetes, Postgres, Redis, cortafuegos ───────────────────────────────
bash "$RAIZ/infra/setup-servidor.sh" | tee /root/setup-servidor.log
DATABASE_URL="$(grep -oE 'postgresql://[^ ]+' /root/setup-servidor.log | head -1 || true)"

# ─── 4. Variables de entorno ─────────────────────────────────────────────────
# Solo se escribe si no existe, para no pisar claves ya puestas a mano.
ENV=/etc/solvity/backend.env
if [ ! -s "$ENV" ]; then
    install -o "$USUARIO" -g "$USUARIO" -m 600 /dev/null "$ENV"
    cat > "$ENV" <<EOF
# Generado por infra/cloud-init.sh el $(date -I). Plantilla completa y
# explicación de cada variable: backend/.env.example
DATABASE_URL=$DATABASE_URL
JWT_SECRET=$(openssl rand -hex 32)
JWT_EXPIRES_IN=7d
REDIS_URL=redis://localhost:6379
CONVERSATION_TTL_SECONDS=172800
PORT=3000
FRONTEND_ORIGIN=https://$DOMINIO,https://www.$DOMINIO
APP_URL=https://$DOMINIO
TRUST_PROXY_HOPS=1
DAILY_AI_CALL_LIMIT=100
MAX_UPLOAD_SIZE_MB=8
MAX_EXTRACTED_CHARS=6000
MAX_TRANSLATION_CHARS=30000
MAX_MEDIA_UPLOAD_SIZE_MB=24

# ─── FALTAN: pon aquí tus claves reales y luego corre: sudo solvity-terminar
ANTHROPIC_API_KEY=
ANTHROPIC_MODEL=claude-sonnet-5
ANTHROPIC_MAX_TOKENS=1024
OPENAI_API_KEY=
WHISPER_MODEL=gpt-4o-mini-transcribe
RESEND_API_KEY=
MAIL_FROM=SOLVITY <onboarding@resend.dev>
ADMIN_EMAILS=
LEADS_NOTIFY_EMAIL=
DO_SPACES_ENDPOINT=https://nyc3.digitaloceanspaces.com
DO_SPACES_REGION=nyc3
DO_SPACES_BUCKET=solvity-uploads
DO_SPACES_KEY=
DO_SPACES_SECRET=

# Respaldo fuera del servidor (ver infra/backup-db.sh). Cualquier servicio
# compatible con S3; idealmente de OTRO proveedor que DigitalOcean.
BACKUP_S3_ENDPOINT=
BACKUP_S3_REGION=auto
BACKUP_S3_BUCKET=
BACKUP_S3_KEY=
BACKUP_S3_SECRET=
EOF
fi

# ─── 5. Servicio y Nginx ─────────────────────────────────────────────────────
cp "$RAIZ/infra/systemd/solvity-backend.service" /etc/systemd/system/
systemctl daemon-reload
systemctl enable solvity-backend
sed "s/server_name .*;/server_name $DOMINIO www.$DOMINIO;/" \
    "$RAIZ/infra/nginx/solvity.conf" > /etc/nginx/sites-available/solvity
ln -sf /etc/nginx/sites-available/solvity /etc/nginx/sites-enabled/solvity
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

# ─── 6. Primer despliegue ────────────────────────────────────────────────────
# El backend arranca aunque falten las claves de IA (solo avisa en el log),
# así que el sitio queda arriba desde ya.
sudo -u "$USUARIO" -i bash -c "cd $RAIZ && COREPACK_ENABLE_DOWNLOAD_PROMPT=0 ./infra/deploy.sh" \
    || echo "!! [init] deploy.sh falló; revisa: journalctl -u solvity-backend -n 50"

# ─── 7. Respaldo nocturno ────────────────────────────────────────────────────
LINEA="0 3 * * * $RAIZ/infra/backup-db.sh >> $CASA/backups/backup.log 2>&1"
# Se escribe la tabla entera: en un servidor nuevo no hay nada que conservar.
# (Leerla antes con `crontab -l` falla cuando aún no existe, y con set -e y
# pipefail eso cortaba el script aquí, antes de crear solvity-terminar.)
echo "$LINEA" | crontab -u "$USUARIO" -

# ─── 8. Ayudante para el último paso ─────────────────────────────────────────
cat > /usr/local/sbin/solvity-terminar <<EOF
#!/usr/bin/env bash
# Reinicia el backend con las claves nuevas y pide el certificado HTTPS.
set -euo pipefail
systemctl restart solvity-backend
sleep 3
systemctl --no-pager status solvity-backend | head -5
certbot --nginx -n --agree-tos --register-unsafely-without-email --redirect \\
    -d $DOMINIO -d www.$DOMINIO
echo "Listo: https://$DOMINIO"
EOF
chmod 755 /usr/local/sbin/solvity-terminar

echo "==> [init] $(date -Is) terminado. Falta: claves en $ENV y 'sudo solvity-terminar'"
