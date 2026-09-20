# SOLVITY — Contexto del proyecto (para retomar con Claude Code)

## Qué es SOLVITY

SOLVITY es una empresa de software colombiana en formación (proyecto de
grado SENA) que construye un **"colega digital"**: un agente de IA de
productividad, no un chatbot genérico. La idea central: convertir
intenciones del usuario en acciones concretas (organizar, priorizar,
recordar, automatizar). **No se entrena un modelo propio** — se construye
sobre la API de Anthropic (Claude), y el valor agregado está en la capa de
producto: personalidad del agente, integraciones, memoria de conversación,
carga de documentos, etc.

Dos líneas de negocio futuras: B2C (suscripción individual) y B2B
(acompañamiento a pymes colombianas). Este repo es el **MVP** para validar
la propuesta: un chat web funcional con autenticación, memoria de
conversación temporal, y carga de documentos.

## Stack técnico

- **Frontend:** React + Vite + TypeScript (sin librerías de UI, estilos inline con variables CSS)
- **Backend:** NestJS + TypeScript
- **Base de datos:** PostgreSQL (vía TypeORM) — solo para usuarios (persistente)
- **Conversaciones:** Redis — efímeras, expiran a las 48h (no van en Postgres)
- **Almacenamiento de archivos:** DigitalOcean Spaces (S3-compatible)
- **IA:** API de Anthropic (Claude), modelo `claude-sonnet-5` por defecto
- **Gestor de paquetes:** pnpm, configurado como **monorepo** (pnpm workspaces) con `backend/` y `frontend/`
- **Entorno del usuario:** Windows con WSL2 (Ubuntu) para Redis; PostgreSQL instalado nativo en Windows (no Docker)

## Estructura del repo

```
solvity-mvp/
├── pnpm-workspace.yaml
├── package.json              # scripts raíz: dev:backend, dev:frontend, build
├── docker-compose.yml        # opcional, no se usa actualmente (Postgres y Redis son nativos)
├── README.md                 # documentación completa de setup y features
├── backend/
│   ├── src/
│   │   ├── main.ts           # bootstrap, CORS (GET/POST/DELETE/PUT/PATCH), ValidationPipe
│   │   ├── app.module.ts     # wiring de todos los módulos + TypeORM + ThrottlerModule
│   │   ├── database.options.ts # config de TypeORM compartida entre la app y el CLI
│   │   ├── data-source.ts    # DataSource que usa el CLI de migraciones
│   │   ├── migrations/       # migraciones versionadas (se aplican al arrancar)
│   │   ├── ai/                       # llama a la API de Anthropic
│   │   │   ├── ai.service.ts         # fetch a api.anthropic.com/v1/messages, SYSTEM_PROMPT del agente
│   │   │   ├── ai.controller.ts      # POST /api/chat (protegido con JWT)
│   │   │   └── ai.module.ts
│   │   ├── users/                    # entidad + service de usuarios (Postgres)
│   │   ├── auth/                     # JWT: register/login/me, guards, estrategia passport-jwt
│   │   ├── redis/redis.module.ts     # cliente ioredis compartido (con logs de conexión)
│   │   ├── quota/quota.service.ts    # cupo diario de llamadas al modelo por usuario (Redis)
│   │   ├── conversations/            # hasta 5 conversaciones por usuario, TTL 48h c/u en Redis
│   │   │   ├── conversation.types.ts
│   │   │   ├── conversations.service.ts   # list/get/create/appendTurns/delete
│   │   │   ├── conversations.controller.ts
│   │   │   └── dto/send-message.dto.ts
│   │   ├── spaces/spaces.service.ts  # sube/firma URLs en DigitalOcean Spaces (S3-compatible)
│   │   ├── files/                    # carga de documentos
│   │   │   ├── text-extraction.ts    # extrae texto de txt/csv/xlsx/xls/pdf
│   │   │   ├── files.service.ts      # valida tipo/tamaño, extrae, sube a Spaces
│   │   │   └── files.controller.ts   # POST /api/files/upload
│   │   ├── translation/               # traducción de documentos al español
│   │   │   ├── chunking.ts           # parte el texto en fragmentos por párrafo
│   │   │   ├── translation.service.ts # clasifica registro + traduce fragmentos (translateText() reutilizable)
│   │   │   ├── translation.controller.ts # POST /api/translate
│   │   │   └── workbook-rebuild.ts   # reconstruye .xlsx/.xls desde el texto traducido
│   │   ├── openai/openai.service.ts  # llama a Whisper (OpenAI) — único punto que sale a OpenAI, no Anthropic
│   │   └── transcription/            # transcribe video/audio y lo traduce
│   │       ├── transcription.service.ts # Whisper -> TranslationService.translateText()
│   │       └── transcription.controller.ts # POST /api/transcribe
│   ├── package.json
│   ├── .env                   # variables reales (no se sube al repo)
│   └── .env.example           # todas las variables documentadas, sin secretos
└── frontend/
    ├── src/
    │   ├── App.tsx             # orquesta: auth gate, vista activa (chat/traducir), conversaciones
    │   ├── auth/                # AuthContext (JWT en localStorage), AuthScreen (login/registro)
    │   ├── components/
    │   │   ├── Header.tsx
    │   │   ├── ViewTabs.tsx           # cambia entre Chat, Traducir y Video
    │   │   ├── ConversationTabs.tsx   # barra de pestañas (máx. 5 conversaciones)
    │   │   ├── ChatWindow.tsx
    │   │   ├── ChatInput.tsx    # incluye botón de adjuntar documento (📎)
    │   │   ├── MessageBubble.tsx
    │   │   ├── TranslateView.tsx      # subir documento → descargar traducido (sin previsualizar)
    │   │   └── TranscribeView.tsx     # subir video/audio → descargar transcripción traducida
    │   ├── services/
    │   │   ├── api.ts           # chat + CRUD de conversaciones
    │   │   ├── filesApi.ts      # upload de documentos
    │   │   ├── translationApi.ts # traducción + descarga (Blob desde fileBase64)
    │   │   └── transcriptionApi.ts # transcripción — reusa TranslationResult/downloadTranslation
    │   ├── index.css           # design tokens + variables de layout responsivo
    │   └── .env.production      # VITE_API_URL=/api (ruta relativa, para producción)
    ├── package.json
│
├── infra/                     # despliegue (Droplet sin Docker)
│   ├── setup-servidor.sh      # prepara un Ubuntu nuevo: Node, Postgres, Redis, Nginx, swap, firewall
│   ├── deploy.sh              # compila, publica el frontend y reinicia el backend
│   ├── backup-db.sh           # pg_dump nocturno, conserva 7 días
│   ├── nginx/solvity.conf     # reverse proxy + estáticos + límites de tamaño y timeouts
│   └── systemd/solvity-backend.service
└── docs/DESPLIEGUE.md         # runbook paso a paso del despliegue
```

## Qué ya está construido (funcional de punta a punta)

1. **Chat con Claude** — `POST /api/chat`, personalidad definida en `ai.service.ts` (`SYSTEM_PROMPT`).
2. **Autenticación** — registro/login con JWT, contraseñas con bcrypt, tabla `users` en Postgres. El chat completo requiere sesión.
3. **Conversaciones persistentes por 48h** — hasta 5 conversaciones simultáneas por usuario, guardadas en Redis con TTL que se refresca en cada mensaje. Se pueden crear, listar, cambiar entre ellas y borrar desde una barra de pestañas en el frontend.
4. **Carga de documentos** — botón 📎 en el chat, acepta `.txt .csv .xlsx .xls .pdf` (nada de imágenes), tamaño máx. configurable (8MB por defecto). El backend extrae el texto, lo trunca a `MAX_EXTRACTED_CHARS` (6000 por defecto), sube el archivo original a DigitalOcean Spaces (ACL privado + URL firmada de descarga), y el texto extraído se antepone al mensaje del usuario antes de mandarlo al agente.
5. **Traducción de documentos** — opción **🌐 Traducir documento** de la barra lateral izquierda desplegable (`ViewTabs.tsx`), separada del chat. **Con vista previa en la mitad derecha de la pantalla** (el usuario la pidió de nuevo el 2026-09-20, revirtiendo la decisión de 2026-09-03 de no mostrarla): el backend manda `translatedText` junto al archivo listo para descargar, y `SplitLayout.tsx` lo muestra. `POST /api/translate` extrae todo el texto del documento (mismas extensiones que la carga), lo parte en fragmentos de ~8000 caracteres cortando por párrafos (`translation/chunking.ts`). Antes de traducir, **una sola llamada clasifica el registro** del documento (tipo de texto/tono/audiencia, ej. "cuento infantil, tono cálido" — `classifyRegister()`, sobre una muestra de 2000 caracteres, con fallback a un registro neutro si falla) para que TODOS los fragmentos traduzcan con el mismo tono en vez de que cada uno lo adivine por separado en paralelo. Los fragmentos se traducen en paralelo con `AiService.complete()` usando `buildTranslationSystemPrompt(registerDescription)`, y arma el archivo de descarga en el MISMO formato del original para .txt/.csv/.xlsx/.xls (`translation/workbook-rebuild.ts` reconstruye la hoja de cálculo a partir de marcadores `--- Hoja: <nombre> ---` en el texto traducido, usando `XLSX.read(csv, {type:'string'})` para el ida y vuelta de CSV — soporta celdas con comas y comillas embebidas). El archivo se arma en el navegador desde `fileBase64` (no se guarda nada en Spaces). Límite: `MAX_TRANSLATION_CHARS` (30.000 por defecto); si se pasa, se rechaza con un error explícito en vez de traducir a medias. **El cupo de IA cobra fragmentos + 1** (la llamada de clasificación), no solo fragmentos — ver `quota.service.ts`.
   - **PDF es la excepción: se entrega como .txt, no como PDF** (decisión del usuario, 2026-09-03, después de investigar a fondo). Se intentó generar un PDF nuevo con `pdfkit` — no hay forma de reconstruir el diseño original, `pdf-parse` solo extrae texto plano — y se encontró, con pruebas repetidas y reproducibles, que **cualquier uso de `zlib` en el mismo proceso que `pdf-parse` (que usa un `pdf.js` de 2016) lo deja incapaz de releer CUALQUIER PDF después, incluidos los que suben las personas al chat**. Ni `pdfkit` ni `pdf-lib` evitan esto — ni siquiera un `zlib.deflateSync()` suelto, sin ninguna librería de PDF. `worker_threads` NO aísla el problema (persiste incluso corriendo zlib en un Worker aparte); un `child_process` de verdad sí, PERO solo si el padre no recibe los bytes por un pipe (stdout) — recibir el PDF generado por pipe reintroduce el mismo fallo en el padre; escribirlo a un archivo y que el padre lo lea de disco sí funciona. Dado lo profundo y frágil del problema, se descartó la función para PDF en vez de aceptar ese riesgo sobre una feature (subida de PDF al chat) que ya funcionaba.
6. **Rate limiting + cupo diario de IA** — dos mecanismos separados. (a) `@nestjs/throttler` limita requests por minuto contando **por usuario** (no por IP, porque detrás de un proxy todos comparten IP); los límites están en los `@Throttle` de cada controlador (chat 20/min, traducción 5/min, upload 10/min, login 10/min, registro 5/hora) y el general de 60/min en `app.module.ts`. (b) `quota/quota.service.ts` lleva en Redis un cupo diario de llamadas al modelo por usuario (`DAILY_AI_CALL_LIMIT`, 100 por defecto; `0` lo desactiva), porque el throttler frena ráfagas pero no pone techo al gasto. El chat consume 1; la traducción consume 1 por fragmento, cobrados todos juntos antes de gastar nada.
7. **Diseño responsivo** — resuelto con **variables CSS** en `index.css` (`--pad-page`, `--pad-panel-x/y`, `--gap-row`, `--font-input`, `--bubble-max-width`, `--tab-max-width`) que una media query redefine por debajo de 640px. Los estilos inline no admiten media queries pero sí pueden leer `var(--algo)`, así que no hubo que reescribir los componentes a clases. Solo dos cosas son clases porque no se pueden expresar con variables: `.app-shell`/`.screen-shell` (`100dvh` con respaldo a `100vh`) y `.hide-on-mobile` (oculta el correo en el header).
8. **Desplegado en producción** — Droplet real de DigitalOcean (Ubuntu 24.04, 2GB, NYC1), IP `157.230.188.126`, accesible **sin dominio ni HTTPS todavía** (pendiente, ver "Qué falta"). Postgres y Redis en la misma máquina, Nginx sirviendo el frontend y enrutando `/api` al backend por 127.0.0.1 (`server_name _;` en vez de un dominio — cuando haya dominio, cambiar por el real y correr certbot, docs/DESPLIEGUE.md pasos 2 y 7), backend bajo systemd como usuario `solvity` sin privilegios. Acceso al repo (privado) vía deploy key en el propio servidor (`~solvity/.ssh/id_ed25519`, solo lectura). Respaldo nocturno de Postgres instalado en cron (3am).
   - **Verificado de punta a punta contra el servidor real** (no solo "debería andar"): sitio responde 200 por la IP pública, `/api` proxea correctamente (401 sin token), registro→login→ruta protegida funciona completo, migración de `users` se aplicó sola en el primer arranque sobre una base nueva, gzip y cache headers correctos, límite de subida (413) confirmado con `curl -v` real, puerto 3000 del backend confirmado NO alcanzable desde internet (solo por 127.0.0.1).
   - **Dos bugs reales encontrados y corregidos en el camino** (no hipotéticos — reproducidos y re-verificados contra el Droplet): (1) `setup-servidor.sh` dejaba `/etc/solvity` como `root:root`, y el usuario `solvity` no podía ni entrar a la carpeta — el servicio de systemd habría fallado leyendo `backend.env`. Corregido a `root:solvity`. (2) `backup-db.sh` no tenía ningún `cd` propio: heredaba el directorio de quien lo invocara, y corrido a mano desde `/root` (algo que cualquiera haría para probarlo) el `find` interno fallaba en silencio por `set -e`, sin imprimir el "OK" aunque el respaldo sí se hubiera hecho. Corregido con un `cd "$DESTINO"` explícito.
   - **Aún sin probar en producción** (por costo/alcance, no por limitación técnica): traducción de documentos, cupo diario de IA, y el diseño responsivo visto en el celular real contra la IP pública.
9. **Transcripción y traducción de video/audio** — pestaña **🎬 Video** (`TranscribeView.tsx`). `POST /api/transcribe` recibe un video/audio (`.mp3 .mp4 .mpeg .mpga .m4a .wav .webm`, **sin `.mov`** — no lo acepta la API de OpenAI, hay que convertirlo a `.mp4` antes de subirlo; límite `MAX_MEDIA_UPLOAD_SIZE_MB`, 24 por defecto, un poco por debajo del límite duro de 25MB de la API), lo transcribe con **Whisper de OpenAI** (`openai/openai.service.ts`, modelo `WHISPER_MODEL`, por defecto `gpt-4o-mini-transcribe` — la mitad de precio que `gpt-4o-transcribe`/`whisper-1`: $0.003/min vs $0.006/min, confirmado en `developers.openai.com/api/docs/pricing` en 2026), y traduce la transcripción al español **reutilizando el mismo pipeline de traducción de documentos** (`TranslationService.translateText()`, extraído de `translateDocument()` para no duplicar la clasificación de registro + fragmentos en paralelo). Único punto del proyecto que llama a un proveedor de IA que no es Anthropic.
   - **Es la primera llamada del proyecto a OpenAI** — necesita su propia API key (`OPENAI_API_KEY`), con costo y facturación separados de Anthropic.
   - **El cupo se cobra en DOS pasos, no en uno** (a diferencia de la traducción de documentos): 1 unidad para la llamada a Whisper, cobrada ANTES de transcribir; y fragmentos+1 para la traducción, cobrada DESPUÉS, porque su costo depende de cuánto texto salió de la transcripción — no se sabe hasta que Whisper ya corrió. Si el cupo se agota justo en el segundo paso, la transcripción (que ya costó dinero en OpenAI) no se puede deshacer. Es una limitación conocida y documentada, no un descuido: los dos costos son secuenciales, no se pueden reservar de una sola vez.
   - **Con vista previa** a la derecha (`SplitLayout.tsx`, compartido con la traducción de documentos).

- **El chat no traduce** (decisión del usuario, 2026-09-20): el `SYSTEM_PROMPT` de `ai.service.ts` le indica al agente que, si le piden traducir documentos, textos largos o audio/video, remita a las secciones "Traducir documento" / "Traducir audio/video". Solo aplica cuando se PIDE traducir: subir un archivo para análisis, resumen, organizar tareas, planificación o seguimiento sigue funcionando normal en el chat.

- **Traducción en vivo** (🎧 en la barra lateral, `LiveView.tsx`): el navegador captura el audio de una pestaña/ventana con `getDisplayMedia` y lo manda por **WebRTC directo a OpenAI** (`gpt-realtime-translate`, con `gpt-realtime-whisper` para el texto original). El backend solo entrega un token efímero (`POST /api/transcribe/live/session`, `OpenAiService.createTranslationClientSecret`), así que la API key no sale del servidor y el audio no pasa por él. Latencia medida: ~1,3 s hasta el primer texto original, traducción 1–2 s después. **Cuesta por minuto de audio** (~$0,034/min, ~$2/hora), no por tokens: cada sesión cobra `LIVE_SESSION_QUOTA_UNITS` (10) del cupo diario y el cliente la corta a los `LIVE_MAX_MINUTES` (30) — ese tope es solo del lado del cliente. Solo Chrome/Edge de escritorio; en Mac solo audio de pestañas. Se probó el flujo completo por WebSocket desde Node con audio real; el camino WebRTC del navegador no se pudo probar en la sesión de desarrollo. Se descartó un primer diseño por segmentos (Whisper + Claude cada pocos segundos) por latencia.

## Qué falta (pendiente, en orden sugerido)

1. **Dominio + HTTPS** — el usuario todavía no tiene dominio comprado. Cuando lo tenga: apuntar dos registros A (`@` y `www`) a `157.230.188.126`, cambiar `server_name _;` por el dominio real en `/etc/nginx/sites-available/solvity` del servidor, actualizar `FRONTEND_ORIGIN` en `/etc/solvity/backend.env`, y correr `sudo certbot --nginx -d tudominio.com -d www.tudominio.com` (docs/DESPLIEGUE.md pasos 2 y 7).
2. **Probar en producción lo que sigue sin ejercitarse**: traducción de documentos, transcripción de video, cupo diario de IA (`DAILY_AI_CALL_LIMIT`), y el diseño responsivo desde un celular real contra la IP pública (en local sí se probó y se corrigió un bug de CORS/localhost, ver más abajo).
3. **Soporte para `.docx`** — descartado por ahora (decisión del usuario, 2026-09-03): agregarlo bien implica aislar tres operaciones en `child_process` por la misma fragilidad de `pdf-parse`/zlib que afecta a PDF (ver "Decisiones de diseño"). Se puede retomar si hace falta; la investigación de factibilidad ya está hecha.
4. **`.mov` para transcripción** — descartado por ahora: la API de OpenAI no lo acepta directamente, haría falta convertirlo con `ffmpeg` en el servidor (una dependencia de sistema nueva, fuera de alcance para este MVP). Es el formato por defecto de video en iPhone, así que es una limitación real de uso, no solo teórica.

## Variables de entorno necesarias (backend/.env)

> La referencia completa y comentada está en `backend/.env.example`. Esta lista
> es solo el resumen.

```
DATABASE_URL=postgresql://usuario:password@localhost:5432/solvity
JWT_SECRET=<generado con openssl rand -hex 32>
JWT_EXPIRES_IN=7d
REDIS_URL=redis://localhost:6379
CONVERSATION_TTL_SECONDS=172800
ANTHROPIC_API_KEY=<clave real>
ANTHROPIC_MODEL=claude-sonnet-5
ANTHROPIC_MAX_TOKENS=1024
OPENAI_API_KEY=<clave real>   # proveedor DISTINTO, solo para transcripción de video (Whisper)
WHISPER_MODEL=gpt-4o-mini-transcribe   # opcional, tiene default en el código
DO_SPACES_ENDPOINT=https://nyc3.digitaloceanspaces.com
DO_SPACES_REGION=nyc3
DO_SPACES_BUCKET=solvity-uploads
DO_SPACES_KEY=<access key>
DO_SPACES_SECRET=<secret key>
MAX_UPLOAD_SIZE_MB=8
MAX_EXTRACTED_CHARS=6000
MAX_TRANSLATION_CHARS=30000   # opcional, tiene default en el código (aplica también a transcripciones)
MAX_MEDIA_UPLOAD_SIZE_MB=24   # opcional; tope para video/audio a transcribir (límite duro de OpenAI: 25MB)
DAILY_AI_CALL_LIMIT=100       # opcional; cupo diario de llamadas al modelo por usuario (0 = sin límite)
PORT=3000
FRONTEND_ORIGIN=http://localhost:5173
TRUST_PROXY_HOPS=1            # solo en producción, detrás de Nginx
```

`frontend/.env` solo necesita `VITE_API_URL=http://localhost:3000/api`.

## Entorno de desarrollo del usuario (importante)

- **Windows**, sin `brew` ni `apt` nativos.
- **PostgreSQL**: instalado nativamente en Windows (no Docker). Se crea la BD/usuario con `psql` normal.
- **Redis**: corre dentro de **WSL2 (Ubuntu)**, instalado con `apt install redis-server`. Se inicia manualmente con `sudo service redis-server start` en cada sesión (no arranca solo). El backend en Windows se conecta vía `localhost:6379` gracias al port-forwarding automático de WSL2.
- No quiere usar Docker por ahora, salvo que sea estrictamente necesario.
- Gestor de paquetes: **pnpm**, no npm.

## Decisiones de diseño / limitaciones conocidas (documentadas para no repetir la discusión)

- **Migraciones en vez de `synchronize`** (ya cambiado). El esquema vive en `src/migrations/`; `synchronize: false` y `migrationsRun: true`, así que las migraciones pendientes se aplican al arrancar el backend. La migración base usa `IF NOT EXISTS` a propósito, para poder adoptar migraciones sin borrar la base local que había creado `synchronize`. Con más de una instancia de la app habría que sacar `migrationsRun` a un paso aparte del despliegue (dos procesos arrancando a la vez migrarían en paralelo).
- Los nombres de constraint en las migraciones (`PK_a3ffb1c0...`) son un sha1 que calcula TypeORM a partir de la tabla y las columnas: hay que respetarlos o `migration:generate` genera migraciones espurias para recrearlos.
- **Un solo dominio en producción.** El frontend y la API se sirven desde el mismo origen (Nginx enruta `/api` al backend). Eso elimina el CORS y, sobre todo, la trampa de Vite: `import.meta.env` se reemplaza en tiempo de COMPILACIÓN, así que un dominio fijo quedaría incrustado en el JavaScript y ninguna variable del servidor podría cambiarlo. Por eso `frontend/.env.production` usa la ruta relativa `VITE_API_URL=/api`.
- **Dos límites de Nginx que hay que mantener sincronizados con el backend**: `client_max_body_size` (12M) debe superar a `MAX_UPLOAD_SIZE_MB` (8), o los archivos mueren con un 413 antes de llegar al backend; y `proxy_read_timeout` (300s) debe superar lo que tarda una traducción larga, o Nginx corta con un 504 mientras el backend sigue gastando tokens.
- **`TRUST_PROXY_HOPS=1` es obligatorio en producción.** Sin eso, Express ve todas las requests con la IP de Nginx y el rate limiting por IP del login pasa a ser global: un solo usuario podría bloquear el login de todos.
- **No generar PDFs en el mismo proceso que `pdf-parse` (usado para extraer texto de PDFs subidos).** Cualquier librería de generación de PDF que use `zlib` (probado con `pdfkit` y `pdf-lib`) deja a `pdf-parse` incapaz de releer cualquier PDF después, en el mismo proceso — ver el punto 5 de "Qué ya está construido" para el detalle completo de cómo se encontró y por qué no se puede evitar con `worker_threads` ni con un `child_process` que devuelva los bytes por stdout. Por esto PDF se excluyó de la traducción "mismo formato" (se entrega como .txt). Si en el futuro se retoma esto, la única vía verificada que funciona es un `child_process` que escribe el PDF a un archivo temporal y el padre lo lee de disco — nunca por un pipe.
- **`.docx` tiene la MISMA fragilidad que PDF, en ambas direcciones.** Verificado (2026-09-03, sesión de la traducción): tanto generar un `.docx` con la librería `docx` como extraer texto de uno con `mammoth` rompen `pdf-parse` en el mismo proceso, cada una por separado. Tiene sentido — un `.docx` es un zip, y el zip usa `zlib` igual que un PDF. Por decisión del usuario, `.docx` no se agregó (ni para subir al chat ni para traducir): agregarlo bien implicaría aislar TRES operaciones en `child_process` (extraer para el chat, extraer para traducir, generar el `.docx` traducido), no solo una como hubiera sido con el PDF. Si se retoma, aplica la misma única vía verificada que funciona: `child_process` que escribe a un archivo temporal, nunca por stdout.
- **Sin pruebas automatizadas, por decisión del usuario** (2026-09-03). No hay ni un `.spec.ts` y no se van a agregar en esta etapa; la verificación es compilación (`pnpm run build`) más prueba manual. No volver a proponerlas salvo que el usuario las pida.
- El texto extraído de documentos se **reinyecta completo en cada turno** de la conversación (queda guardado como parte del mensaje en el historial de Redis). Esto es aceptable para MVP pero encarece el costo de tokens si la conversación sigue después de adjuntar un documento grande. Mejora futura: RAG con base de datos vectorial en vez de "pegar" el documento completo.
- El borrado automático de archivos en Spaces a las 48h **no es código**, es una regla de "Lifecycle" configurada en el panel de DigitalOcean (prefijo `uploads/`, expira a los 2 días).
- Ya se corrigió un bug de CORS que solo permitía `GET`/`POST` (bloqueaba `DELETE` de conversaciones) — ahora `main.ts` permite `GET, POST, DELETE, PUT, PATCH`.
- **Probar desde el celular: "localhost" no sirve.** El celular interpreta "localhost" como el propio celular, no el PC — un `fetch` a `http://localhost:3000/api` desde el navegador del celular falla con "Load failed" (el error típico de Safari cuando el `fetch` ni conecta), sin que sea un bug de la app. Hace falta la IP LAN del PC en `frontend/.env` (`VITE_API_URL=http://192.168.x.x:3000/api`, obtenida con `ipconfig`) y esa misma IP agregada a `FRONTEND_ORIGIN` en `backend/.env` (`main.ts` acepta varios orígenes separados por coma). El firewall de Windows normalmente NO es el problema si Node ya tiene reglas de entrada — revisar eso primero con `Get-NetFirewallRule` antes de sospechar del firewall.

## Acceso al servidor de producción

- **Droplet**: DigitalOcean, Ubuntu 24.04, 2GB/1CPU, región NYC1, IP `157.230.188.126`. Sin dominio todavía (ver "Qué falta").
- **SSH**: `ssh -i ~/.ssh/id_ed25519_solvity root@157.230.188.126` (llave dedicada, generada en la sesión del despliegue, sin passphrase).
- **La app corre como el usuario `solvity`** (sin privilegios), código en `/home/solvity/solvity-mvp`, servido por systemd (`solvity-backend.service`).
- **Secretos de producción**: `/etc/solvity/backend.env` (600, solvity:solvity — el directorio es `root:solvity 750`, no `root:root`, ver el bug corregido más arriba). `JWT_SECRET` de producción es **distinto** al de desarrollo.
- **Acceso al repo privado**: deploy key de solo lectura en `~solvity/.ssh/id_ed25519` del propio servidor, agregada a GitHub → Settings → Deploy keys.
- **Desplegar un cambio**: `ssh` al servidor, `sudo su - solvity`, `cd solvity-mvp && ./infra/deploy.sh`.
- **Logs**: `sudo journalctl -u solvity-backend -f`.
- Runbook completo con todos los pasos: `docs/DESPLIEGUE.md`.

## Cómo correr el proyecto (resumen)

```bash
# una sola vez
pnpm install    # desde la raíz, instala backend + frontend

# cada sesión de desarrollo
# 1. Levantar Postgres (ya instalado nativo en Windows)
# 2. En WSL: sudo service redis-server start
cd backend && pnpm start:dev     # o desde la raíz: pnpm dev:backend
cd frontend && pnpm dev          # o desde la raíz: pnpm dev:frontend

# las migraciones pendientes se aplican solas al arrancar el backend;
# para inspeccionarlas: cd backend && pnpm migration:show
```
