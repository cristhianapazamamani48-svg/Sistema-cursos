# ============================================================
# Stage 1: Build Frontend (Vite + React)
# ============================================================
FROM node:22-alpine AS frontend-builder

WORKDIR /app/frontend

COPY frontend/package*.json ./
RUN npm ci

ARG VITE_GOOGLE_CLIENT_ID
ENV VITE_GOOGLE_CLIENT_ID=$VITE_GOOGLE_CLIENT_ID

COPY borradores_legales.md /app/borradores_legales.md
COPY frontend/ ./
RUN npm run build

# ============================================================
# Stage 2: Build Backend (NestJS)
# ============================================================
FROM node:22-alpine AS backend-builder

WORKDIR /app/backend

COPY backend/package*.json ./
RUN npm ci

COPY backend/ ./
RUN npm run build

# ============================================================
# Stage 3: Production image
# ============================================================
FROM node:22-alpine AS production

WORKDIR /app

# Cliente PostgreSQL compatible con PostgreSQL 18 (Railway) para ejecutar pg_dump en backup.js
RUN apk add --no-cache postgresql18-client \
  || apk add --no-cache --repository=https://dl-cdn.alpinelinux.org/alpine/edge/main postgresql18-client \
  || apk add --no-cache postgresql-client

COPY backend/package*.json ./
RUN npm ci --omit=dev

COPY --from=backend-builder /app/backend/dist ./dist

# Migraciones SQL y script que las aplica al arrancar
COPY backend/migrations ./migrations
COPY backend/scripts ./scripts
COPY --from=frontend-builder /app/frontend/dist ./public

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

CMD ["sh", "-c", "node scripts/migrate.js && node dist/main"]
