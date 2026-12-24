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
