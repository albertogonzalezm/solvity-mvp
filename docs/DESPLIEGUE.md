# Despliegue de SOLVITY en DigitalOcean

Guía para poner SOLVITY en internet en un solo Droplet, sin Docker.

## La arquitectura

Todo corre en una sola máquina, bajo un solo dominio:

```
                    internet
                       │
                       ▼
              ┌──────────────────┐
              │ Nginx   :80/:443 │   HTTPS (certbot)
              └────────┬─────────┘
                       │
        ┌──────────────┴──────────────┐
        ▼                             ▼
  /  (todo lo demás)              /api/*
  archivos estáticos         proxy a 127.0.0.1:3000
  /var/www/solvity                   │
                                     ▼
                          ┌────────────────────┐
                          │ backend NestJS     │
                          │ (systemd, usuario  │
                          │  solvity)          │
                          └─────┬──────────┬───┘
                                ▼          ▼
                          PostgreSQL     Redis
                          (localhost)  (localhost)
```

**Por qué un solo dominio.** El frontend y la API se sirven desde el mismo
origen, y eso elimina dos problemas de un plumazo:

- **No hay CORS.** El navegador no hace petición cross-origin, así que no hay
  preflight ni cabeceras que ajustar.
- **No hay que hornear el dominio en el build.** Vite reemplaza
  `import.meta.env` en tiempo de compilación, no de ejecución: si
  `VITE_API_URL` tuviera un dominio fijo, quedaría incrustado en el JavaScript
  y ninguna variable del servidor podría cambiarlo después. Con
  `VITE_API_URL=/api` (ruta relativa, en `frontend/.env.production`), el mismo
  build funciona en cualquier dominio.

**Por qué Postgres y Redis en la misma máquina.** Las versiones administradas
de DigitalOcean cuestan ~15 USD/mes cada una. En el Droplet van incluidas en
el precio. A cambio, los respaldos y las actualizaciones corren por tu cuenta
(ver el paso 8). Además, al ser locales, no hace falta configurarles TLS.

## Costo

| Concepto | USD/mes |
|---|---|
| Droplet básico (2GB RAM, recomendado) | 12 |
| Droplet mínimo (1GB), funciona con swap pero va justo | 6 |
| Respaldos automáticos del Droplet (20% del precio) | 1.20 – 2.40 |
| Dominio .com, prorrateado | ~1 |
| **Total realista** | **~14 USD/mes** |

Postgres, Redis, Nginx y el certificado HTTPS no cuestan nada extra. Aparte va
el consumo de la API de Anthropic, que depende del uso y está acotado por
`DAILY_AI_CALL_LIMIT`.

Sobre la RAM: con 1GB el sitio *funciona*, pero compilar el frontend durante
el despliegue es lo que más memoria consume y puede morir con "JavaScript heap
out of memory". El `setup-servidor.sh` crea 2GB de swap justamente para eso.
Si puedes gastar 6 dólares más, el Droplet de 2GB te ahorra el problema.

---

## Atajo: todo de una vez con `infra/cloud-init.sh`

Los pasos 3 a 8 se pueden hacer solos al crear el Droplet. En **Create →
Droplet → Advanced options → Add initialization scripts** (o en `user_data`
si se crea por la API), pega `infra/cloud-init.sh` después de reemplazar
`__DOMINIO__` y `__DEPLOY_KEY__` (la llave privada de una deploy key de solo
lectura; la pública va en GitHub → Settings → Deploy keys).

El script clona, corre `setup-servidor.sh`, escribe `/etc/solvity/backend.env`
con la `DATABASE_URL` y un `JWT_SECRET` nuevos, instala el servicio y Nginx,
hace el primer despliegue y deja el respaldo nocturno en cron. Su avance
queda en `/var/log/solvity-init.log`. Al terminar solo faltan dos cosas que
no deben pasar por el script porque son secretos:

```bash
sudo nano /etc/solvity/backend.env    # ANTHROPIC_API_KEY, RESEND_API_KEY, etc.
sudo solvity-terminar                 # reinicia el backend y pide el HTTPS
```

`solvity-terminar` necesita que el dominio ya apunte a la IP nueva (paso 2).
Con Cloudflare, deja los registros en **DNS only** (nube gris) al menos
mientras certbot emite el certificado.

## Paso 1 — Crear el Droplet

En el panel de DigitalOcean: **Create → Droplet**.

- Región: la más cercana a tus usuarios. Para Colombia, **New York**.
- Imagen: **Ubuntu 24.04 LTS**.
- Tamaño: **Basic → Regular → 2GB / 1 CPU** (12 USD/mes).
- Autenticación: **SSH Key**, más segura que contraseña. Si no tienes llave,
  en tu Windows corre `ssh-keygen -t ed25519` y pega el contenido de
  `C:\Users\gonza\.ssh\id_ed25519.pub`.
- Marca **Enable backups** si quieres los respaldos automáticos.

Anota la IP que te asignen.

## Paso 2 — Apuntar el dominio

En el panel de tu proveedor de dominio, crea dos registros **A** hacia la IP
del Droplet:

| Tipo | Nombre | Valor |
|---|---|---|
| A | @ | la IP del Droplet |
| A | www | la IP del Droplet |

La propagación tarda entre minutos y algunas horas. Comprueba con
`nslookup tudominio.com`.

Haz esto **antes** del paso 7: certbot verifica que el dominio realmente
apunte a este servidor antes de emitir el certificado.

## Paso 3 — Preparar el servidor

```bash
ssh root@LA_IP_DEL_DROPLET

curl -fsSLO https://raw.githubusercontent.com/albertogonzalezm/solvity-mvp/main/infra/setup-servidor.sh

# LÉELO antes de ejecutarlo. Nunca corras como root un script bajado de
# internet sin mirar qué hace.
less setup-servidor.sh

bash setup-servidor.sh
```

Instala Node, pnpm, PostgreSQL, Redis, Nginx y certbot; crea el usuario
`solvity` sin privilegios; activa el cortafuegos; y crea 2GB de swap.

**Al terminar imprime la `DATABASE_URL` con la contraseña generada. Cópiala
en ese momento**: no queda guardada en ningún otro lado.

## Paso 4 — Clonar el repositorio

```bash
sudo su - solvity
git clone https://github.com/albertogonzalezm/solvity-mvp.git
cd solvity-mvp
pnpm install --frozen-lockfile
```

Como el repositorio es privado, GitHub va a pedir credenciales. Lo más cómodo
es una *deploy key*: genera una llave en el servidor con `ssh-keygen -t ed25519`
y pega la pública en **Settings → Deploy keys** del repositorio en GitHub.

## Paso 5 — Las variables de entorno

Aquí van tus claves reales. El archivo vive **fuera del repositorio**, en
`/etc/solvity/backend.env`, precisamente para que no pueda acabar en un commit
por accidente.

```bash
exit   # volver a root
sudo install -o solvity -g solvity -m 600 /dev/null /etc/solvity/backend.env
sudo nano /etc/solvity/backend.env
```

Usa `backend/.env.example` como plantilla y **cambia esto** respecto a tu
`.env` de desarrollo:

```bash
# La que imprimió setup-servidor.sh en el paso 3
DATABASE_URL=postgresql://solvity:LA_CLAVE_GENERADA@localhost:5432/solvity

# Genera uno NUEVO, distinto al de desarrollo:  openssl rand -hex 32
JWT_SECRET=...

# Tu dominio real, no localhost
FRONTEND_ORIGIN=https://tudominio.com

# Imprescindible detrás de Nginx: le dice a Express cuántos proxies de
# confianza tiene delante. Sin esto, el rate limiting del login vería a todos
# los usuarios con la IP de Nginx y bastaría uno para bloquear a los demás.
TRUST_PROXY_HOPS=1
```

El resto (`ANTHROPIC_API_KEY`, `DO_SPACES_*`, los límites) igual que en
desarrollo. El modo `600` significa que solo el usuario `solvity` puede leerlo.

## Paso 6 — Instalar el servicio y Nginx

```bash
cd /home/solvity/solvity-mvp

# El servicio del backend
sudo cp infra/systemd/solvity-backend.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now solvity-backend
sudo systemctl status solvity-backend      # debe decir "active (running)"

# Nginx
sudo cp infra/nginx/solvity.conf /etc/nginx/sites-available/solvity
sudo nano /etc/nginx/sites-available/solvity    # cambia server_name por tu dominio
sudo ln -s /etc/nginx/sites-available/solvity /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t                              # verifica la sintaxis
sudo systemctl reload nginx
```

El backend aplica las migraciones pendientes solo, al arrancar. Si algo falla:

```bash
sudo journalctl -u solvity-backend -n 50 --no-pager
```

Ahora el primer despliegue, que compila y publica el frontend:

```bash
sudo su - solvity
cd solvity-mvp && ./infra/deploy.sh
```

## Paso 7 — HTTPS

Con el dominio ya apuntando al servidor (paso 2):

```bash
sudo certbot --nginx -d tudominio.com -d www.tudominio.com
```

Certbot pide un correo, obtiene el certificado y **reescribe la configuración
de Nginx solo**: agrega el bloque HTTPS y convierte el de HTTP en una
redirección. No hay que editar nada a mano.

La renovación automática queda instalada. Compruébala con
`sudo certbot renew --dry-run`.

## Paso 8 — Respaldos

```bash
sudo su - solvity
crontab -e
```

Agrega esta línea:

```
0 3 * * * /home/solvity/solvity-mvp/infra/backup-db.sh >> /home/solvity/backups/backup.log 2>&1
```

Un `pg_dump` diario a las 3am, conservando 7 días. Solo respalda PostgreSQL,
que es lo único con datos irrecuperables (los usuarios): las conversaciones
viven en Redis y expiran a las 48h de todos modos.

**Ojo con esto**: un respaldo que vive en el Droplet se pierde con el Droplet.
Ya pasó: DigitalOcean borró el primer servidor por falta de pago y con él la
base de datos y todos sus `pg_dump`. Por eso `backup-db.sh` sube cada respaldo
a un almacenamiento S3 si defines `BACKUP_S3_*` en `backend.env`. Usa **otro
proveedor** que DigitalOcean (Cloudflare R2 tiene 10GB gratis), porque si la
cuenta de DigitalOcean cae, Spaces y los respaldos del Droplet caen con ella.
Y activa el cobro automático con tarjeta en DigitalOcean.

---

## El día a día

**Desplegar un cambio.** Commit y push desde tu máquina, y luego:

```bash
ssh solvity@tu-droplet
cd solvity-mvp && ./infra/deploy.sh
```

El script compila todo *antes* de tocar lo que está sirviendo, así que una
compilación rota no tumba el sitio.

**Ver los logs.**

```bash
sudo journalctl -u solvity-backend -f          # backend, en vivo
sudo tail -f /var/log/nginx/error.log          # nginx
```

**Reiniciar.** `sudo systemctl restart solvity-backend`

## Cuando algo falla

| Síntoma | Causa probable |
|---|---|
| **502 Bad Gateway** | El backend está caído. `sudo journalctl -u solvity-backend -n 50` |
| **504 Gateway Timeout al traducir** | El documento tardó más que `proxy_read_timeout` (300s). Súbelo en la config de Nginx, o baja `MAX_TRANSLATION_CHARS` |
| **413 Request Entity Too Large** | El archivo supera `client_max_body_size` (12M) en Nginx. Debe estar por encima de `MAX_UPLOAD_SIZE_MB` |
| **El login se bloquea para todos** | Falta `TRUST_PROXY_HOPS=1`. Sin eso, Express ve a todos con la IP de Nginx y el límite de 10 intentos/min queda compartido |
| **`pnpm build` muere con "heap out of memory"** | Poca RAM. Comprueba el swap con `free -h`; si no hay, vuelve a correr `setup-servidor.sh` |
| **El backend no arranca tras reiniciar el Droplet** | Postgres tardó más en levantar. El servicio reintenta 5 veces; revisa con `systemctl status` |
| **Los cambios del frontend no se ven** | Caché del navegador. Los assets llevan hash e `index.html` va con `no-cache`, así que Ctrl+Shift+R debería bastar |
