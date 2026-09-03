# SOLVITY — MVP

MVP del "colega digital" SOLVITY: un chat donde la persona usuaria habla con un agente
de IA orientado a productividad. El proyecto **no entrena ni construye un modelo propio**:
consume la API de Anthropic (Claude) como motor de inteligencia y SOLVITY aporta la
capa de producto (personalidad del agente, interfaz, y a futuro: memoria, integraciones
con WhatsApp/calendario, y agentes especializados por caso de uso).

## Arquitectura

```
solvity-mvp/
├── pnpm-workspace.yaml   define el monorepo (backend + frontend)
├── package.json          scripts de conveniencia para correr ambos
├── backend/     NestJS — expone POST /api/chat y habla con Anthropic
└── frontend/    React + Vite — interfaz de chat
```

El frontend **nunca** ve la API key del proveedor de IA: solo habla con el backend,
y es el backend quien llama a Anthropic. Esto es importante para no exponer la key
en el navegador.

```
Usuario → React (frontend) → NestJS (backend) → API de Anthropic → respuesta → …de vuelta
```

## Requisitos

- Node.js 18 o superior
- pnpm 9+ (`npm install -g pnpm` si no lo tienes, o `corepack enable`)
- Una API key de Anthropic: https://console.anthropic.com/settings/keys
- Una API key de OpenAI (opcional, solo para transcribir video/audio): https://platform.openai.com/api-keys

## Instalación (una sola vez, desde la raíz)

```bash
pnpm install
```

Esto instala las dependencias de `backend` y `frontend` de una vez, porque el
proyecto está configurado como **pnpm workspace** (ver `pnpm-workspace.yaml`).
pnpm guarda los paquetes en un store global y los enlaza, así que instalar es
más rápido y ocupa menos disco que con npm, sobre todo con dos proyectos
Node.js en el mismo repo.

## 1. Backend

```bash
cd backend
cp .env.example .env
# Edita .env y pega tu ANTHROPIC_API_KEY
pnpm start:dev
```

O desde la raíz, sin cambiar de carpeta: `pnpm dev:backend`.

Queda escuchando en `http://localhost:3000/api`.

### Endpoint principal

`POST /api/chat`

```json
{
  "messages": [
    { "role": "user", "content": "Ayúdame a organizar mi semana" }
  ]
}
```

Respuesta:

```json
{ "reply": "Claro, empecemos por..." }
```

## 2. Frontend

En otra terminal:

```bash
cd frontend
cp .env.example .env
pnpm dev
```

O desde la raíz: `pnpm dev:frontend`.

Abre `http://localhost:5173`.

## Base de datos y autenticación (nuevo)

Se agregó PostgreSQL (vía TypeORM) y autenticación con JWT. Solo los **usuarios**
son persistentes por ahora; las conversaciones todavía no se guardan en base de
datos (eso viene en el siguiente paso, con TTL de 48h en Redis).

### Base de datos: usa tu PostgreSQL local

Como ya tienes PostgreSQL instalado, no necesitas Docker para esto. Solo crea
la base de datos y el usuario que espera `backend/.env.example`:

```bash
# entra a psql como tu usuario administrador de Postgres
psql postgres

-- dentro de psql:
CREATE USER solvity WITH PASSWORD 'solvity';
CREATE DATABASE solvity OWNER solvity;
\q
```

Si prefieres usar otro usuario/contraseña/nombre de base de datos que ya
tengas configurado, no hay problema — solo ajusta `DATABASE_URL` en
`backend/.env` para que coincida, por ejemplo:

```
DATABASE_URL=postgresql://tu_usuario:tu_password@localhost:5432/tu_basededatos
```

Al arrancar el backend (`pnpm dev:backend`), TypeORM aplica las migraciones
pendientes y crea la tabla `users`. Ver
[Migraciones de base de datos](#migraciones-de-base-de-datos-nuevo) más abajo.

También define `JWT_SECRET` en `backend/.env` (puedes generar uno con
`openssl rand -hex 32`).

<details>
<summary>Alternativa: levantar Postgres con Docker (opcional, no es necesario si ya tienes uno instalado)</summary>

```bash
docker compose up -d db
```

Esto usa el `docker-compose.yml` de la raíz con las mismas credenciales de
`backend/.env.example`.
</details>

### Nuevos endpoints

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/auth/register` | `{ email, password, fullName? }` → crea la cuenta y devuelve un token |
| POST | `/api/auth/login` | `{ email, password }` → devuelve un token |
| GET | `/api/auth/me` | Requiere `Authorization: Bearer <token>` → datos del usuario logueado |
| POST | `/api/chat` | Ahora **requiere** `Authorization: Bearer <token>` |

### Frontend

El chat ya no es accesible sin sesión: si no hay token guardado, se muestra
una pantalla de login/registro (`src/auth/AuthScreen.tsx`). El token se
guarda en `localStorage` y se reenvía en cada request al backend
(`src/auth/AuthContext.tsx`).

### Redis: hasta 5 conversaciones guardadas por usuario (expiran en 48h)

Cada usuario puede tener **hasta 5 conversaciones** guardadas al mismo tiempo.
Cada una vive en su propia clave de Redis con TTL de 48h (configurable en
`CONVERSATION_TTL_SECONDS`), que se refresca cada vez que se le manda un
mensaje. Si intentas crear una sexta, el backend responde con un error claro
pidiendo borrar alguna primero. Las conversaciones también se pueden borrar
manualmente en cualquier momento desde la barra de pestañas del frontend.

Si no tienes Redis instalado:

```bash
# WSL / Ubuntu / Debian
sudo apt update && sudo apt install redis-server -y
sudo service redis-server start
redis-cli ping   # debe responder PONG

# macOS
brew install redis && brew services start redis
```

<details>
<summary>Alternativa: levantar Redis con Docker (opcional)</summary>

```bash
docker compose up -d redis
```
</details>

`backend/.env.example` ya trae `REDIS_URL=redis://localhost:6379` apuntando
a una instalación local por defecto.

### ¿Cómo sé que el backend está conectado a Redis?

Tres formas, de más a menos directa:

1. **Logs al arrancar**: al correr `pnpm dev:backend`, deberías ver en la
   consola `[RedisModule] Conectado a Redis en redis://localhost:6379`. Si
   en cambio ves `Error de conexión a Redis`, no está conectado (revisa que
   el servicio de Redis esté corriendo).
2. **Manda un mensaje** desde el chat y luego, en la terminal donde corre
   Redis, ejecuta `redis-cli keys "conv:*"` — deberías ver una clave como
   `conv:<tu-user-id>:<conversation-id>` con el contenido de esa conversación.
3. **`redis-cli monitor`**: corre ese comando en una terminal aparte mientras
   usas el chat — vas a ver en vivo cada comando (`SET`, `GET`, `ZADD`, etc.)
   que el backend le manda a Redis.

### Nuevos endpoints (conversaciones)

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/conversations` | Lista (id, título, fechas) de las conversaciones vigentes, más reciente primero |
| POST | `/api/conversations` | Crea una conversación nueva (falla si ya hay 5) |
| GET | `/api/conversations/:id` | Mensajes completos de una conversación |
| DELETE | `/api/conversations/:id` | Borra una conversación específica |
| POST | `/api/chat` | Ahora recibe `{ conversationId: string, content: string }` |

### Frontend

Debajo del header hay una **barra de pestañas** con las conversaciones
guardadas (máximo 5): click para cambiar de una a otra, `×` para borrar una,
y `+ Nueva` para crear otra (se deshabilita al llegar al límite). Al iniciar
sesión, si no tienes ninguna conversación, se crea una automáticamente.

## Carga de documentos + DigitalOcean Spaces (nuevo)

Ahora se pueden adjuntar documentos (`.txt`, `.csv`, `.xlsx`, `.xls`, `.pdf` —
nada de imágenes) al chat con el botón 📎. El backend extrae el texto,
sube el archivo original a **DigitalOcean Spaces**, y le pasa el texto
extraído al agente como contexto para responder con mayor precisión.

### 1. Crea el Space en DigitalOcean

1. Panel de DigitalOcean → **Spaces Object Storage** → *Create Space*.
2. Elige una región (ej. `nyc3`) y un nombre único (ej. `solvity-uploads`).
3. Ve a **API → Spaces Keys** → *Generate New Key* → copia el **Access Key** y el **Secret Key** (el secret solo se muestra una vez).
4. Pega esos valores en `backend/.env`:
   ```
   DO_SPACES_ENDPOINT=https://nyc3.digitaloceanspaces.com
   DO_SPACES_REGION=nyc3
   DO_SPACES_BUCKET=solvity-uploads
   DO_SPACES_KEY=<tu access key>
   DO_SPACES_SECRET=<tu secret key>
   ```
   (el `ENDPOINT` cambia según la región que elegiste — DigitalOcean te lo muestra en el Space que creaste).

### 2. Borrado automático a las 48h

Los objetos no se borran por código: se configura una **regla de Lifecycle**
en el propio Space, igual que hicimos con la retención de conversaciones.

1. Dentro del Space → pestaña **Settings** → **Lifecycle Rules** → *Add Rule*.
2. Prefijo: `uploads/`
3. Acción: *Expire objects* → 2 días.
4. Guarda. DigitalOcean se encarga de borrar los archivos vencidos solo.

### Límites y validaciones

- Extensiones permitidas: `.txt`, `.csv`, `.xlsx`, `.xls`, `.pdf`. Cualquier
  otra cosa (incluidas imágenes) se rechaza con un error claro.
- Tamaño máximo: `MAX_UPLOAD_SIZE_MB` (8MB por defecto).
- El texto extraído se recorta a `MAX_EXTRACTED_CHARS` (6000 por defecto) antes
  de mandarlo al modelo, para controlar el costo de tokens por mensaje.

### Nuevo endpoint

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/files/upload` | `multipart/form-data` con campo `file` → `{ fileName, extractedText, truncated, downloadUrl }` |

### Limitación conocida (MVP)

El texto extraído se antepone directamente al mensaje del chat, y ese
mensaje completo queda guardado como parte del historial de la conversación
en Redis. Esto significa que si sigues chateando después de adjuntar un
documento grande, ese texto se vuelve a mandar al modelo en cada turno
siguiente (afecta el costo, no la corrección). Para producción real, lo
ideal sería no reinyectar el documento completo en cada turno — por ejemplo
con una base de datos vectorial (RAG) que solo trae los fragmentos
relevantes. Fuera de alcance para este MVP.

## Traducción de documentos (nuevo)

Pestaña aparte del chat (**🌐 Traducir**): se sube un documento en otro idioma
y el backend devuelve la traducción al español, lista para descargar — no hay
previsualización del texto traducido en pantalla, a propósito (decisión del
usuario): solo el archivo. Para `.txt`, `.csv`, `.xlsx` y `.xls`, la descarga
sale en el **mismo formato** del original (una hoja de cálculo se traduce y
sigue siendo una hoja de cálculo, con sus hojas, filas y columnas — aunque
colores, fórmulas y estilos no se conservan, porque ya se pierden en la
extracción, antes incluso de traducir). Los `.pdf` son la excepción: se
devuelven como `.txt`, no como PDF (ver más abajo por qué).

La traducción **ajusta el registro** (formal/informal, técnico, para niños,
etc.) al tipo de documento detectado — ver el paso 4 de "Cómo funciona".

Reutiliza la misma extracción de texto que la carga de documentos
(`files/text-extraction.ts`), así que acepta las mismas extensiones:
`.txt`, `.csv`, `.xlsx`, `.xls`, `.pdf`.

### Cómo funciona

1. `POST /api/translate` recibe el archivo y extrae **todo** su texto (a
   diferencia del chat, aquí no se recorta a `MAX_EXTRACTED_CHARS`).
2. Si el documento supera `MAX_TRANSLATION_CHARS` (30.000 por defecto, unas
   15 páginas), se rechaza con un error explícito. Nunca se traduce a medias
   en silencio.
3. El texto se parte en fragmentos de ~8.000 caracteres cortando en límites
   de párrafo (`translation/chunking.ts`), para que ninguna llamada al modelo
   se quede sin espacio de salida.
4. Antes de traducir, **una sola llamada corta** clasifica el registro del
   documento (tipo de texto, tono, audiencia — ej. "cuento infantil, tono
   cálido" o "artículo académico formal") a partir de una muestra de 2.000
   caracteres. Se hace una vez por documento, no por fragmento: si cada
   fragmento adivinara el tono por su cuenta, dos fragmentos en paralelo del
   mismo documento podrían sonar distinto entre sí. Si esta llamada falla,
   no tumba la traducción — sigue con un registro neutro.
5. Los fragmentos se traducen **en paralelo** con `AiService.complete()`,
   todos con el mismo registro detectado en el paso anterior, usando un
   system prompt de traductor (`buildTranslationSystemPrompt()` en
   `translation/translation.service.ts`) distinto al del agente conversacional.
6. Las traducciones se vuelven a unir en orden. Para `.xlsx`/`.xls`,
   `translation/workbook-rebuild.ts` reconstruye la hoja de cálculo separando
   el texto traducido por los marcadores `--- Hoja: <nombre> ---` que ya trae
   desde la extracción, y usa `XLSX.read(csv, { type: 'string' })` para
   convertir cada bloque de vuelta a una hoja real — el mismo parser que usa
   la librería para escribir, así que celdas con comas o comillas dentro
   sobreviven el ciclo completo. Para el resto de formatos, el texto se manda
   tal cual.

El archivo original **no** se sube a Spaces y la traducción **no** se guarda:
el archivo de descarga se arma en el navegador a partir de `fileBase64`.
Traducir el mismo documento dos veces cuesta dos veces.

### Por qué los PDF se devuelven como .txt, no como PDF

No es una limitación de tiempo: se intentó generar un PDF nuevo con el texto
traducido (usando `pdfkit`) y se encontró, con pruebas repetidas y
reproducibles, que **generar un PDF en el mismo proceso donde vive
`pdf-parse` lo deja incapaz de volver a leer cualquier PDF después** —
incluidos los que las personas suben al chat. La causa es una fragilidad del
`pdf.js` de 2016 que trae `pdf-parse`, disparada por cualquier uso de `zlib`
en el proceso (se confirmó que ni siquiera hace falta una librería de PDF: un
`zlib.deflateSync()` suelto ya lo dispara). Ni cambiar de librería (`pdf-lib`)
ni aislar la generación en un `worker_thread` lo evita. Solo un `child_process`
de verdad lo hace, y únicamente si el resultado se pasa por un archivo
temporal — devolverlo por stdout (un pipe) reintroduce el mismo fallo en el
proceso padre. Dado lo profundo y frágil del problema, se decidió no arriesgar
una función que ya funcionaba (la subida de PDF al chat) por esta.

### Nuevo endpoint

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/translate` | `multipart/form-data` con campo `file` → `{ fileName, translatedFileName, mimeType, fileBase64, sourceChars, chunks }` |

### Variable de entorno opcional

```
MAX_TRANSLATION_CHARS=30000
```

Subirla permite traducir documentos más largos, a costa de más tokens y más
espera (cada 8.000 caracteres es una llamada al modelo).

## Transcripción y traducción de video/audio (nuevo)

Pestaña aparte (**🎬 Video**): se sube un video o audio y el backend devuelve
un `.txt` con lo que se dice, transcrito y traducido al español. Es el
**único punto del proyecto que llama a un proveedor de IA que no es
Anthropic** — la transcripción usa Whisper, de OpenAI.

### Cómo funciona

1. `POST /api/transcribe` recibe el archivo (`.mp3 .mp4 .mpeg .mpga .m4a .wav
   .webm` — **sin `.mov`**, ver más abajo) hasta `MAX_MEDIA_UPLOAD_SIZE_MB`
   (24MB por defecto, justo debajo del límite duro de 25MB de la API de
   OpenAI).
2. Se cobra **1 unidad de cupo** para la llamada a Whisper, y se envía el
   archivo a `POST https://api.openai.com/v1/audio/transcriptions`
   (`openai/openai.service.ts`), con el modelo `WHISPER_MODEL`
   (`gpt-4o-mini-transcribe` por defecto — la mitad de precio que
   `gpt-4o-transcribe` o `whisper-1`: $0.003/min vs $0.006/min, confirmado
   en `developers.openai.com/api/docs/pricing` en 2026).
3. Si la transcripción supera `MAX_TRANSLATION_CHARS`, se rechaza con un
   error explícito (mismo límite y mismo criterio que la traducción de
   documentos).
4. La transcripción se traduce al español **reutilizando el mismo pipeline**
   que la traducción de documentos (`TranslationService.translateText()`):
   clasificación de registro + fragmentos en paralelo con el mismo tono. Se
   cobra fragmentos + 1 de cupo, en un segundo paso.
5. Devuelve un `.txt` — no se intenta reconstruir ningún formato de video o
   audio, ni se guarda el archivo original en ningún lado (ni en Spaces, ni
   en OpenAI).

**El cupo se cobra en dos pasos, no en uno.** A diferencia de la traducción
de documentos (que reserva todo el cupo de una sola vez, antes de gastar
nada), acá no se puede: el costo de la traducción depende de cuánto texto
salió de la transcripción, que no se sabe hasta que Whisper ya corrió. Si el
cupo se agota justo después de transcribir, la transcripción (que ya costó
dinero en OpenAI) queda hecha pero sin traducir — es una limitación conocida
del diseño, no un descuido.

### `.mov` no está soportado

Es el formato por defecto de video en iPhone, y la API de OpenAI no lo
acepta directamente — solo `mp3, mp4, mpeg, mpga, m4a, wav, webm`.
Soportarlo requeriría convertir el archivo con `ffmpeg` en el servidor (una
dependencia de sistema nueva), fuera de alcance para este MVP. La interfaz
avisa esto y sugiere convertir el video a `.mp4` antes de subirlo.

### Nuevo endpoint

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/transcribe` | `multipart/form-data` con campo `file` → `{ fileName, translatedFileName, mimeType, fileBase64, sourceChars, chunks }` (misma forma que `/api/translate`) |

### Variables de entorno

```
OPENAI_API_KEY=sk-...          # OBLIGATORIA para esta función — proveedor distinto, costo aparte
WHISPER_MODEL=gpt-4o-mini-transcribe   # opcional
MAX_MEDIA_UPLOAD_SIZE_MB=24            # opcional
```

## Control de abuso y de costos (nuevo)

Son **dos mecanismos distintos** porque resuelven problemas distintos.

### 1. Rate limiting (ráfagas)

`@nestjs/throttler` limita cuántas requests se aceptan por minuto. El conteo va
**por usuario autenticado**, no por IP: detrás de un reverse proxy todos los
usuarios comparten IP, así que limitar por IP castigaría a unos por otros. Si
no hay sesión (login, registro), cae de vuelta a la IP.

| Endpoint | Límite | Por qué |
|---|---|---|
| `POST /api/chat` | 20 / min | Cada mensaje es una llamada al modelo |
| `POST /api/translate` | 5 / min | Un documento largo son varias llamadas + CPU de extracción |
| `POST /api/transcribe` | 5 / min | Cada video son dos proveedores de IA distintos (Whisper + Claude) y varios MB de subida |
| `POST /api/files/upload` | 10 / min | Gasta almacenamiento en Spaces y CPU |
| `POST /api/auth/login` | 10 / min | Freno de fuerza bruta de contraseñas |
| `POST /api/auth/register` | 5 / hora | Sin esto se crean usuarios en masa, y cada uno trae su propio cupo |
| resto (`/api/conversations`) | 60 / min | Son baratos: solo tocan Redis |

Los límites viven en los decoradores `@Throttle` de cada controlador, y el
general en `ThrottlerModule.forRoot()` dentro de `app.module.ts`.

### 2. Cupo diario de IA (gasto)

El rate limiting **no pone techo al gasto**: 20 mensajes por minuto son casi
29.000 al día. Para eso está `quota/quota.service.ts`, que lleva en Redis un
contador de llamadas al modelo por usuario y por día calendario (hora de
Colombia, no UTC):

- Un mensaje de chat consume **1**.
- Una traducción consume **una por fragmento, más una de clasificación de
  registro** (un documento de 30.000 caracteres consume 5: 4 fragmentos + 1),
  y se cobran todas juntas antes de gastar nada, para que un documento no se
  traduzca a medias al llegar al tope.
- Una transcripción de video consume **1 por la llamada a Whisper, más
  fragmentos + 1 por la traducción de esa transcripción** — pero en DOS pasos
  separados, no de una sola vez: el costo de la traducción no se sabe hasta
  que Whisper ya transcribió. Si el cupo se agota en el segundo paso, la
  transcripción (que ya costó dinero en OpenAI) queda hecha pero sin
  traducir.
- Al pasarse, el backend responde `429` con un mensaje claro que el frontend
  ya muestra en rojo.

```
DAILY_AI_CALL_LIMIT=100
```

Ponerlo en `0` desactiva el cupo (el backend lo avisa con un warning al
arrancar).

### Limitaciones conocidas

- El throttler guarda sus contadores **en memoria**: se reinician al reiniciar
  el backend y no se comparten entre instancias. Para un solo Droplet es
  suficiente; con más de una instancia habría que usar
  `@nestjs/throttler-storage-redis`. El cupo diario sí está en Redis, así que
  ese no se pierde al reiniciar.
- Al poner Nginx delante habrá que configurar `trust proxy` en Express, o todas
  las requests parecerán venir de la IP del proxy y el límite por IP del login
  se volverá global.

## Migraciones de base de datos (nuevo)

Antes se usaba `synchronize: true`, que crea y actualiza las tablas solo a
partir de las entidades. Es cómodo, pero también significa que renombrar una
propiedad de una entidad puede **borrar una columna con datos reales** sin
preguntar. Ahora el esquema se maneja con migraciones versionadas.

- `src/migrations/` — las migraciones, en orden por su timestamp.
- `src/database.options.ts` — la config de TypeORM, compartida entre la app y
  el CLI para que no se desincronicen.
- `src/data-source.ts` — el `DataSource` que usa el CLI (no arranca Nest, así
  que las variables las inyecta Node con `--env-file=.env`).

`migrationsRun: true` está activo, así que **al arrancar el backend se aplican
las migraciones pendientes solas**. No hay que correr nada a mano en
desarrollo.

### Comandos

```bash
cd backend

# Ver qué migraciones hay y cuáles están aplicadas ([X] = aplicada)
pnpm migration:show

# Aplicar las pendientes (normalmente no hace falta: se aplican al arrancar)
pnpm migration:run

# Deshacer la última
pnpm migration:revert

# Después de cambiar una entidad, generar la migración correspondiente:
pnpm migration:generate src/migrations/NombreDelCambio
```

`migration:generate` compara las entidades contra la base de datos **que esté
conectada**, y escribe el SQL de la diferencia. Revisa siempre el archivo que
genera antes de confiar en él, sobre todo si borra columnas.

### Sobre la migración base

`1788393600000-BaselineUsers.ts` crea la tabla `users` con `IF NOT EXISTS`, a
propósito: en una base que ya la tenía (la de desarrollo, creada por el viejo
`synchronize`) no hace nada y solo queda registrada como aplicada, mientras que
en una base nueva sí crea todo. Eso permitió pasar a migraciones sin borrar la
base local.

Los nombres de constraint que se ven ahí (`PK_a3ffb1c0...`,
`IDX_97672ac8...`) no son arbitrarios: TypeORM los deriva de un sha1 del
nombre de la tabla y de las columnas. Tienen que ser exactamente esos, o el
próximo `migration:generate` los vería como distintos y generaría una
migración para borrarlos y recrearlos. Se verificó aplicando la migración
sobre una base vacía y comprobando que `migration:generate` no encuentra
ninguna diferencia contra la entidad.

## Diseño responsivo (nuevo)

Los componentes usan estilos inline, y los estilos inline **no admiten media
queries**. En vez de reescribirlos todos a clases CSS, el layout responsivo se
maneja con **variables CSS**: los componentes leen `var(--pad-page)`,
`var(--bubble-max-width)`, etc., y una media query en `index.css` redefine esas
variables por debajo de 640px.

```css
:root { --pad-page: 20px; --bubble-max-width: 72%; ... }
@media (max-width: 639px) { :root { --pad-page: 14px; --bubble-max-width: 88%; } }
```

**Al agregar componentes nuevos, usa esos tokens en vez de números fijos** —
si escribes `padding: 20` a mano, ese componente no se adapta.

Dos cosas que no se pueden expresar así y por eso son clases:

- `.app-shell` / `.screen-shell`: usan `100dvh` con respaldo a `100vh`. En
  celular, `100vh` incluye la barra de direcciones del navegador, lo que dejaba
  la caja de escribir por debajo del borde visible de la pantalla.
- `.hide-on-mobile`: oculta el correo del usuario en el header, que empujaba el
  botón de cerrar sesión fuera de pantalla.

Otros detalles resueltos: los campos de texto suben a 16px en celular (por
debajo de eso Safari de iOS hace zoom al enfocarlos), las burbujas y los
nombres de archivo cortan con `overflow-wrap` en vez de desbordar, y el
textarea del chat lleva `minWidth: 0` para poder encogerse sin empujar el
botón de enviar.

## Despliegue en producción (nuevo)

Arquitectura elegida: **un solo Droplet de DigitalOcean, sin Docker**, con Postgres
y Redis en la misma máquina, Nginx como reverse proxy y HTTPS con Let's Encrypt.
Los archivos ya están en el repo, listos para ejecutarse contra un servidor real:

```
infra/
├── setup-servidor.sh          # prepara un Ubuntu 24.04 nuevo (una sola vez)
├── deploy.sh                  # compila, publica el frontend, reinicia el backend
├── backup-db.sh                # pg_dump nocturno de Postgres, conserva 7 días
├── nginx/solvity.conf          # reverse proxy: /api al backend, estáticos, límites
└── systemd/solvity-backend.service
```

**Guía completa paso a paso, con costos y solución de problemas:**
[`docs/DESPLIEGUE.md`](docs/DESPLIEGUE.md).

Dos cambios de código que la arquitectura de un solo dominio exige, y que ya están
hechos:

- `frontend/.env.production` fija `VITE_API_URL=/api` (ruta relativa). Vite hornea
  `import.meta.env` en tiempo de compilación, así que un dominio fijo quedaría
  incrustado en el JavaScript sin forma de cambiarlo después; con una ruta relativa
  el mismo build sirve para cualquier dominio.
- `backend/src/main.ts` activa `trust proxy` en Express cuando existe la variable
  `TRUST_PROXY_HOPS` (solo en producción, detrás de Nginx). Sin esto, el rate
  limiting por IP del login vería a todos los usuarios con la IP de Nginx.

## Qué incluye este MVP

- Chat de una sola conversación (sin login, sin persistencia en base de datos todavía).
- El historial de la conversación se reenvía en cada request (arquitectura stateless).
- Personalidad del agente definida en `backend/src/ai/ai.service.ts` (`SYSTEM_PROMPT`),
  fácil de ajustar sin tocar el frontend.
- Manejo de errores básico: si la API falla, el mensaje se muestra en rojo en el chat.

## Próximos pasos sugeridos (no incluidos en este MVP)

- **Persistencia**: guardar conversaciones y usuarios (Postgres + Prisma o TypeORM).
- **Autenticación**: login para diferenciar el plan B2C (personas) del B2B (equipos/pymes).
- **Streaming de respuesta**: usar Server-Sent Events o `stream: true` en la API de
  Anthropic para que el texto aparezca palabra por palabra en vez de esperar la respuesta completa.
- **Agentes especializados**: distintos `SYSTEM_PROMPT` / herramientas según el caso de
  uso (productividad, seguimiento comercial, etc.), tal como está descrito en el estudio
  de mercado del proyecto.
- **Soporte para `.docx` y `.mov`**: investigado, descartado por ahora — ver "Decisiones
  de diseño" en `Context.md`.

## Cambiar de proveedor de IA

Dos proveedores distintos, dos lugares distintos:

- **El chat y la traducción de texto** (Claude/Anthropic) están aislados en
  `backend/src/ai/ai.service.ts`. Para usar OpenAI ahí también, hay que cambiar la URL
  (`https://api.openai.com/v1/chat/completions`), el header de autenticación
  (`Authorization: Bearer <key>`) y el formato del body/response. El resto del proyecto
  (controller, DTOs, frontend) no cambia, porque toda la lógica del proveedor está aislada
  en ese único archivo.
- **La transcripción de video/audio** (`backend/src/openai/openai.service.ts`) **ya usa
  OpenAI** (Whisper) — es la única llamada del proyecto que no va a Claude, porque
  Anthropic no ofrece transcripción de audio. No hay nada que cambiar ahí a menos que se
  quiera probar otro proveedor de speech-to-text.
