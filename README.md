# Plataforma de Cursos Virtuales

Plataforma web para alojar y vender cursos en línea con consumo asíncrono, progreso por bloques de 10s y pasarelas de pago bolivianas.

## Estructura del Proyecto

```text
├── backend/                # API REST con NestJS 11, Drizzle ORM y PostgreSQL 16
│   ├── migrations/         # Esquema SQL inicial y migraciones
│   └── src/                # auth, courses, lessons, progress, database
├── frontend/               # SPA con React, Vite, TypeScript y Tailwind CSS
├── docker-compose.yml      # Base de datos PostgreSQL para desarrollo
├── .gitignore
└── README.md
```

## Requisitos
- Node.js 22 LTS
- Docker y Docker Compose

## Puesta en marcha

1. **Levantar PostgreSQL:**
   ```bash
   docker compose up -d
   ```

2. **Iniciar Backend:**
   ```bash
   cd backend
   npm install
   npm run start:dev
   ```

3. **Iniciar Frontend:**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Abre [http://localhost:5173](http://localhost:5173) en tu navegador.

## Primer Superadmin en Producción (uso único)

En producción (`NODE_ENV=production`), el script `backend/scripts/seed.js` **únicamente** crea el primer usuario con rol `superadmin` a partir de variables de entorno obligatorias:

- `SEED_ADMIN_EMAIL`: correo del primer superadmin (obligatorio).
- `SEED_ADMIN_PASSWORD`: contraseña inicial de mínimo 8 caracteres (obligatorio; sin clave fija por defecto).
- `SEED_ADMIN_NAME`: nombre para mostrar (opcional; por defecto `Super Administrador`).

Reglas de seguridad del script en producción:
- No crea usuarios ni cursos de demostración.
- No sobrescribe cuentas existentes (`ON CONFLICT (email) DO NOTHING`) y aborta sin cambios si ya existe algún usuario con rol `superadmin` o si el correo ya está registrado.

### Cómo ejecutarlo una sola vez

1. Define temporalmente las variables `SEED_ADMIN_EMAIL` y `SEED_ADMIN_PASSWORD` (y `DATABASE_URL` con la URL pública o privada según donde corras el comando).
2. Ejecuta **una sola vez**:
   ```bash
   # Desde la carpeta backend en producción (o vía Railway CLI con la URL pública de Postgres)
   NODE_ENV=production SEED_ADMIN_EMAIL=admin@tudominio.com SEED_ADMIN_PASSWORD="TuClaveSeguraDe12+Chars" node scripts/seed.js
   ```
3. Verifica en consola el mensaje `[seed] Primer superadmin creado correctamente`.
4. **Elimina inmediatamente** `SEED_ADMIN_EMAIL` y `SEED_ADMIN_PASSWORD` de las variables del servicio en producción y no agregues `seed.js` al arranque permanente del contenedor (`Dockerfile`).

## Respaldos Automáticos y Restauración

El script [backend/scripts/backup.js](backend/scripts/backup.js) genera respaldos comprimidos (`educasuite-backup-YYYYMMDD-HHMMSS.sql.gz`) con `pg_dump` y conserva automáticamente las **14 copias más recientes** (`BACKUP_RETENTION_COUNT=14`).

### Destinos soportados
- **Carpeta local (`BACKUP_DEST=local`):** guarda en `BACKUP_DIR` (por defecto `backend/backups/`). Útil para desarrollo o un volumen montado en servidor.
- **Almacenamiento S3 compatible (`BACKUP_DEST=s3`):** compatible con AWS S3, Cloudflare R2, MinIO o Railway Buckets usando las variables `BACKUP_S3_ENDPOINT`, `BACKUP_S3_REGION`, `BACKUP_S3_BUCKET`, `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY`, `BACKUP_S3_PREFIX` y `BACKUP_S3_FORCE_PATH_STYLE`.

### Programar respaldo diario en Railway (Cron)
1. El [Dockerfile](Dockerfile) ya instala `postgresql18-client` (`pg_dump` compatible con PostgreSQL 18) en la etapa `production` y el contenedor incluye el comando `npm run backup` (`node scripts/backup.js`).
2. En tu proyecto de Railway, crea un nuevo servicio conectado al mismo repositorio usando el mismo `Dockerfile`.
3. Configura las variables del servicio de respaldo:
   - `DATABASE_URL=${{Postgres.DATABASE_URL}}`
   - `BACKUP_DEST=s3` (recomendado en Railway, ya que el disco del contenedor sin volumen es efímero) y tus credenciales `BACKUP_S3_*`
   - `BACKUP_RETENTION_COUNT=14`
4. En **Settings → Cron Schedule** del servicio de respaldo, asigna la expresión diaria (por ejemplo `0 3 * * *` para las 03:00 UTC) y como **Start Command**:
   ```bash
   npm run backup
   ```
5. Para comprobar manualmente dentro de la imagen Docker que `pg_dump` y `backup.js` funcionan:
   ```bash
   docker build -t educasuite-prod .
   docker run --rm --env-file backend/.env educasuite-prod sh -c "pg_dump --version && npm run backup"
   ```

### Cómo restaurar un respaldo `.sql.gz`
1. Descarga el archivo `educasuite-backup-YYYYMMDD-HHMMSS.sql.gz` desde tu bucket S3 o carpeta de respaldos.
2. **(Recomendado)** Detén temporalmente la app o restaura sobre una base de datos limpia para verificar integridad antes de cambiar tráfico:
   ```bash
   # Linux / macOS
   gunzip -c educasuite-backup-20261223-030000.sql.gz | psql "$DATABASE_URL"
   ```
   En Windows PowerShell (con `psql` y `gzip` o Node.js):
   ```powershell
   node -e "const fs=require('fs'),zlib=require('zlib'); fs.createReadStream('educasuite-backup-20261223-030000.sql.gz').pipe(zlib.createGunzip()).pipe(process.stdout)" | psql $env:DATABASE_URL
   ```
3. Tras restaurar, ejecuta `node backend/scripts/migrate.js` para confirmar que `_migrations` coincide con el esquema actual y verifica la salud en `GET /api`.
