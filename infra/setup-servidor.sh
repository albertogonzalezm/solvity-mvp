#!/usr/bin/env bash
#
# Preparación de un Droplet nuevo de Ubuntu 24.04 para SOLVITY.
# Se ejecuta UNA SOLA VEZ, como root, en un servidor recién creado:
#
#   ssh root@IP_DEL_DROPLET
#   bash setup-servidor.sh
#
# Es idempotente: volver a correrlo no rompe nada.
#
# Lo que NO hace (queda para docs/DESPLIEGUE.md, porque necesita decisiones
# tuyas): apuntar el dominio, pedir el certificado HTTPS, y escribir el
# archivo de variables de entorno con las claves reales.

set -euo pipefail

USUARIO="solvity"
BD_NOMBRE="solvity"
BD_USUARIO="solvity"
VERSION_NODE="24"

if [ "$(id -u)" -ne 0 ]; then
    echo "Este script tiene que correr como root. Usa: sudo bash $0"
    exit 1
fi

echo "==> 1/9 Actualizando el sistema"
apt-get update -qq
DEBIAN_FRONTEND=noninteractive apt-get upgrade -y -qq

echo "==> 2/9 Instalando paquetes base"
DEBIAN_FRONTEND=noninteractive apt-get install -y -qq \
    curl git rsync ufw nginx postgresql redis-server \
    certbot python3-certbot-nginx unattended-upgrades

echo "==> 3/9 Instalando Node.js $VERSION_NODE"
# Se usa la misma versión mayor que en desarrollo, para no descubrir
# diferencias de comportamiento del runtime recién en producción.
if ! command -v node >/dev/null || [ "$(node -v | cut -d. -f1 | tr -d v)" != "$VERSION_NODE" ]; then
    curl -fsSL "https://deb.nodesource.com/setup_${VERSION_NODE}.x" | bash -
    DEBIAN_FRONTEND=noninteractive apt-get install -y -qq nodejs
fi
corepack enable
corepack prepare pnpm@9.7.0 --activate
echo "    node $(node -v), pnpm $(pnpm -v)"

echo "==> 4/9 Creando espacio de intercambio (swap)"
# Compilar el frontend con Vite es lo que más memoria consume del despliegue.
# En un Droplet de 1GB sin swap, `pnpm build` muere con "JavaScript heap out
# of memory". 2GB de swap lo evitan por poco más de un dólar de disco.
if [ ! -f /swapfile ]; then
    fallocate -l 2G /swapfile
    chmod 600 /swapfile
    mkswap /swapfile >/dev/null
    swapon /swapfile
    echo '/swapfile none swap sw 0 0' >> /etc/fstab
    echo "    2GB de swap activados"
else
    echo "    ya existía, se deja como está"
fi

echo "==> 5/9 Creando el usuario $USUARIO"
# La app NO corre como root. Si alguien lograra ejecutar código a través de
# ella, quedaría limitado a lo que puede hacer este usuario.
if ! id "$USUARIO" >/dev/null 2>&1; then
    adduser --disabled-password --gecos "" "$USUARIO"
fi

# Permiso mínimo de sudo: solo reiniciar su propio servicio, sin contraseña.
# Es lo único que deploy.sh necesita de root.
cat > /etc/sudoers.d/solvity-deploy <<EOF
$USUARIO ALL=(root) NOPASSWD: /bin/systemctl restart solvity-backend, /bin/systemctl status solvity-backend
EOF
chmod 440 /etc/sudoers.d/solvity-deploy
visudo -c -q -f /etc/sudoers.d/solvity-deploy

echo "==> 6/9 Configurando PostgreSQL"
systemctl enable --now postgresql
if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='$BD_USUARIO'" | grep -q 1; then
    CLAVE_BD="$(openssl rand -hex 24)"
    sudo -u postgres psql -qc "CREATE USER $BD_USUARIO WITH PASSWORD '$CLAVE_BD';"
    sudo -u postgres createdb -O "$BD_USUARIO" "$BD_NOMBRE"
    # La clave se escribe una sola vez, aquí, para que puedas copiarla al
    # archivo de entorno. No queda guardada en ningún otro lado.
    echo ""
    echo "    ############################################################"
    echo "    #  DATABASE_URL para /etc/solvity/backend.env — cópiala:"
    echo "    #"
    echo "    #  postgresql://$BD_USUARIO:$CLAVE_BD@localhost:5432/$BD_NOMBRE"
    echo "    ############################################################"
    echo ""
else
    echo "    el usuario de base de datos ya existía; se conserva su clave"
fi

echo "==> 7/9 Configurando Redis"
systemctl enable --now redis-server
# Redis solo escucha en localhost (es el default de Ubuntu). Nunca debe quedar
# expuesto a internet: no trae autenticación activada por defecto.
if ! grep -qE "^bind 127.0.0.1" /etc/redis/redis.conf; then
    echo "    AVISO: revisa que /etc/redis/redis.conf tenga 'bind 127.0.0.1'"
fi

echo "==> 8/9 Configurando el cortafuegos"
ufw allow OpenSSH >/dev/null
ufw allow 'Nginx Full' >/dev/null
ufw --force enable >/dev/null
# El puerto 3000 del backend NO se abre: solo Nginx habla con él, por
# 127.0.0.1. Exponerlo saltaría el rate limiting y el HTTPS.
echo "    abiertos: SSH, HTTP, HTTPS. El backend (3000) queda solo interno."

echo "==> 9/9 Creando directorios"
mkdir -p /etc/solvity /var/www/solvity /home/$USUARIO/backups
chown "$USUARIO:$USUARIO" /var/www/solvity /home/$USUARIO/backups
# Dueño root, grupo $USUARIO: root escribe el archivo de secretos (paso 5 del
# runbook) y el servicio de systemd (que corre como $USUARIO) puede ENTRAR a
# la carpeta para leerlo. Con root:root a secas, aunque el archivo quedara
# 600 solvity:solvity, el propio directorio le habría negado el paso — ni
# systemd habría podido abrirlo. Verificado con un despliegue real.
chown "root:$USUARIO" /etc/solvity
chmod 750 /etc/solvity

echo ""
echo "════════════════════════════════════════════════════════════════"
echo " Servidor preparado. Sigue en docs/DESPLIEGUE.md desde el paso 4:"
echo "   - clonar el repositorio como el usuario $USUARIO"
echo "   - escribir /etc/solvity/backend.env con las claves reales"
echo "   - instalar el servicio y la configuración de Nginx"
echo "   - apuntar el dominio y pedir el certificado con certbot"
echo "════════════════════════════════════════════════════════════════"
