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
│   │   └── translation/              # traducción de documentos al español
│   │       ├── chunking.ts           # parte el texto en fragmentos por párrafo
│   │       ├── translation.service.ts # prompt de traductor + fragmentos en paralelo
│   │       └── translation.controller.ts # POST /api/translate
│   ├── package.json
│   ├── .env                   # variables reales (no se sube al repo)
│   └── .env.example           # las 20 variables documentadas, sin secretos
└── frontend/
    ├── src/
    │   ├── App.tsx             # orquesta: auth gate, vista activa (chat/traducir), conversaciones
    │   ├── auth/                # AuthContext (JWT en localStorage), AuthScreen (login/registro)
    │   ├── components/
    │   │   ├── Header.tsx
    │   │   ├── ViewTabs.tsx           # cambia entre Chat y Traducir documento
    │   │   ├── ConversationTabs.tsx   # barra de pestañas (máx. 5 conversaciones)
    │   │   ├── ChatWindow.tsx
    │   │   ├── ChatInput.tsx    # incluye botón de adjuntar documento (📎)
    │   │   ├── MessageBubble.tsx
    │   │   └── TranslateView.tsx      # subir documento → previsualizar → descargar .txt
    │   ├── services/
    │   │   ├── api.ts           # chat + CRUD de conversaciones
    │   │   ├── filesApi.ts      # upload de documentos
    │   │   └── translationApi.ts # traducción + descarga del .txt (Blob)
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
5. **Traducción de documentos** — pestaña **🌐 Traducir** (`ViewTabs.tsx`) separada del chat. `POST /api/translate` extrae todo el texto del documento (mismas extensiones que la carga), lo parte en fragmentos de ~8000 caracteres cortando por párrafos (`translation/chunking.ts`), traduce los fragmentos en paralelo con `AiService.complete()` usando `TRANSLATION_SYSTEM_PROMPT`, y devuelve el texto unido. El `.txt` se arma en el navegador con un `Blob` (no se guarda nada en Spaces). Límite: `MAX_TRANSLATION_CHARS` (30.000 por defecto); si se pasa, se rechaza con un error explícito en vez de traducir a medias.
6. **Rate limiting + cupo diario de IA** — dos mecanismos separados. (a) `@nestjs/throttler` limita requests por minuto contando **por usuario** (no por IP, porque detrás de un proxy todos comparten IP); los límites están en los `@Throttle` de cada controlador (chat 20/min, traducción 5/min, upload 10/min, login 10/min, registro 5/hora) y el general de 60/min en `app.module.ts`. (b) `quota/quota.service.ts` lleva en Redis un cupo diario de llamadas al modelo por usuario (`DAILY_AI_CALL_LIMIT`, 100 por defecto; `0` lo desactiva), porque el throttler frena ráfagas pero no pone techo al gasto. El chat consume 1; la traducción consume 1 por fragmento, cobrados todos juntos antes de gastar nada.
7. **Diseño responsivo** — resuelto con **variables CSS** en `index.css` (`--pad-page`, `--pad-panel-x/y`, `--gap-row`, `--font-input`, `--bubble-max-width`, `--tab-max-width`) que una media query redefine por debajo de 640px. Los estilos inline no admiten media queries pero sí pueden leer `var(--algo)`, así que no hubo que reescribir los componentes a clases. Solo dos cosas son clases porque no se pueden expresar con variables: `.app-shell`/`.screen-shell` (`100dvh` con respaldo a `100vh`) y `.hide-on-mobile` (oculta el correo en el header).
8. **Infraestructura de despliegue (archivos listos, sin ejecutar)** — decisión: **un solo Droplet, sin Docker**, con Postgres y Redis en la misma máquina (las versiones administradas de DO cuestan ~15 USD/mes cada una). Nginx sirve el frontend estático y enruta `/api` al backend por 127.0.0.1; el backend corre bajo systemd como usuario `solvity` sin privilegios. Todo en `infra/`, con el runbook en `docs/DESPLIEGUE.md`.

## Qué falta (pendiente, en orden sugerido)

1. **Audio (fuera de alcance por ahora)** — decisión ya tomada con el usuario: transcribir audio requeriría un servicio de speech-to-text aparte (ej. Whisper de OpenAI), que implica otra API key y otro costo. Se pospuso a una fase futura.
2. **Ejecutar el despliegue** — los archivos ya están en el repo (`infra/`, `docs/DESPLIEGUE.md`); falta correrlo contra un servidor real. Requiere acciones que solo puede hacer el usuario: crear el Droplet, apuntar el dominio y pedir el certificado con certbot.
3. **Probar en vivo** — traducción, rate limiting, cupo diario y responsivo están verificados solo por compilación; nunca se han ejecutado.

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
DO_SPACES_ENDPOINT=https://nyc3.digitaloceanspaces.com
DO_SPACES_REGION=nyc3
DO_SPACES_BUCKET=solvity-uploads
DO_SPACES_KEY=<access key>
DO_SPACES_SECRET=<secret key>
MAX_UPLOAD_SIZE_MB=8
MAX_EXTRACTED_CHARS=6000
MAX_TRANSLATION_CHARS=30000   # opcional, tiene default en el código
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
- **Sin pruebas automatizadas, por decisión del usuario** (2026-09-03). No hay ni un `.spec.ts` y no se van a agregar en esta etapa; la verificación es compilación (`pnpm run build`) más prueba manual. No volver a proponerlas salvo que el usuario las pida.
- El texto extraído de documentos se **reinyecta completo en cada turno** de la conversación (queda guardado como parte del mensaje en el historial de Redis). Esto es aceptable para MVP pero encarece el costo de tokens si la conversación sigue después de adjuntar un documento grande. Mejora futura: RAG con base de datos vectorial en vez de "pegar" el documento completo.
- El borrado automático de archivos en Spaces a las 48h **no es código**, es una regla de "Lifecycle" configurada en el panel de DigitalOcean (prefijo `uploads/`, expira a los 2 días).
- Ya se corrigió un bug de CORS que solo permitía `GET`/`POST` (bloqueaba `DELETE` de conversaciones) — ahora `main.ts` permite `GET, POST, DELETE, PUT, PATCH`.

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
