#!/usr/bin/env bash
#
# Despliegue de SOLVITY. Se ejecuta EN EL SERVIDOR, como el usuario `solvity`:
#
#   ssh solvity@tu-droplet
#   cd ~/solvity-mvp && ./infra/deploy.sh
#
# Orden deliberado: primero se compila TODO y solo si eso funciona se toca lo
# que está sirviendo. Así una compilación rota no deja el sitio caído.

set -euo pipefail

RUTA_ESTATICOS="/var/www/solvity"
SERVICIO="solvity-backend"

cd "$(dirname "$0")/.."
RAIZ="$(pwd)"

echo "==> Desplegando desde $RAIZ"

# ─── 1. Traer el código ──────────────────────────────────────────────────────
echo "==> Trayendo los últimos cambios"
git pull --ff-only

echo "    commit: $(git rev-parse --short HEAD) — $(git log -1 --format=%s)"

# ─── 2. Dependencias ─────────────────────────────────────────────────────────
# --frozen-lockfile falla si package.json y el lockfile no concuerdan, en vez
# de resolver versiones nuevas por su cuenta. En un despliegue eso es lo que
# se quiere: instalar exactamente lo que se probó.
echo "==> Instalando dependencias"
pnpm install --frozen-lockfile

# ─── 3. Compilar ─────────────────────────────────────────────────────────────
# Nada de lo que sigue toca el sitio en producción. Si algo falla aquí, el
# script muere (set -e) y lo que está sirviendo sigue intacto.
echo "==> Compilando el backend"
pnpm --filter solvity-backend run build

echo "==> Compilando el frontend"
# Vite toma frontend/.env.production, que apunta VITE_API_URL a /api
pnpm --filter solvity-frontend run build

# ─── 4. Publicar el frontend ─────────────────────────────────────────────────
# --delete borra los assets de despliegues anteriores. Sin eso, /var/www se
# llena de JavaScript viejo que ya nadie pide.
echo "==> Publicando el frontend en $RUTA_ESTATICOS"
rsync -a --delete "$RAIZ/frontend/dist/" "$RUTA_ESTATICOS/"

# ─── 5. Reiniciar el backend ─────────────────────────────────────────────────
# Al arrancar, el backend aplica solo las migraciones pendientes
# (migrationsRun está activo en database.options.ts).
echo "==> Reiniciando $SERVICIO"
sudo systemctl restart "$SERVICIO"

# ─── 6. Comprobar que quedó vivo ─────────────────────────────────────────────
echo "==> Esperando a que el backend responda"
for intento in $(seq 1 15); do
    if curl -fsS -o /dev/null "http://127.0.0.1:3000/api/conversations"; then
        break  # 200: improbable sin token, pero vivo
    fi
    # 401 significa que el backend está arriba y el guard de JWT respondió:
    # es exactamente la señal de vida que buscamos.
    if [ "$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/api/conversations)" = "401" ]; then
        break
    fi
    if [ "$intento" -eq 15 ]; then
        echo "!! El backend no respondió en 15 intentos. Revisa:"
        echo "   sudo journalctl -u $SERVICIO -n 50 --no-pager"
        exit 1
    fi
    sleep 2
done

echo ""
echo "==> Listo. Backend: $(systemctl is-active "$SERVICIO")"
echo "    Logs en vivo: sudo journalctl -u $SERVICIO -f"
