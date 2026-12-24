// Script de inicialización controlada.
// - En producción (NODE_ENV=production): SOLO crea el primer usuario superadmin
//   usando SEED_ADMIN_EMAIL y SEED_ADMIN_PASSWORD obligatorias, sin contraseñas fijas
//   y sin sobrescribir cuentas ni datos existentes.
// - En desarrollo (NODE_ENV!==production): crea datos locales de prueba de forma idempotente.

const { Client } = require('pg');
const bcrypt = require('bcrypt');

function resolveDatabaseUrl() {
  return (
    process.env.DATABASE_URL ||
    `postgresql://${process.env.DB_USER || 'postgres'}:${process.env.DB_PASSWORD || 'postgres'}@${process.env.DB_HOST || 'localhost'}:${process.env.DB_PORT || 5433}/${process.env.DB_NAME || 'plataforma_cursos'}`
  );
}

async function seedProductionSuperadmin() {
  const email = (process.env.SEED_ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD || '';
  const fullName = (process.env.SEED_ADMIN_NAME || 'Super Administrador').trim();

  if (!email || !password) {
    console.error(
      '[seed] ERROR: En producción SEED_ADMIN_EMAIL y SEED_ADMIN_PASSWORD son obligatorias.',
    );
    process.exit(1);
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error('[seed] ERROR: SEED_ADMIN_EMAIL no tiene un formato de correo válido.');
    process.exit(1);
  }

  if (password.length < 8) {
    console.error(
      '[seed] ERROR: SEED_ADMIN_PASSWORD debe tener al menos 8 caracteres.',
    );
    process.exit(1);
  }

  const client = new Client({ connectionString: resolveDatabaseUrl() });
  await client.connect();

  try {
    // 1. Verificar si ya existe un superadmin para garantizar uso único e idempotente
    const existingSuperadmin = await client.query(
      `SELECT id, email FROM users WHERE role = 'superadmin' LIMIT 1;`,
    );

    if (existingSuperadmin.rowCount > 0) {
      console.log(
        `[seed] Ya existe un usuario superadmin (${existingSuperadmin.rows[0].email}). No se realizaron cambios.`,
      );
      return;
    }

    // 2. Verificar que el correo no pertenezca a otra cuenta existente (nunca pisar cuentas)
    const existingEmail = await client.query(
      `SELECT id, role FROM users WHERE email = $1 LIMIT 1;`,
      [email],
    );

    if (existingEmail.rowCount > 0) {
      console.error(
        `[seed] ERROR: Ya existe una cuenta registrada con el correo ${email} (rol: ${existingEmail.rows[0].role}). No se sobrescribió la cuenta.`,
      );
      process.exitCode = 1;
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const insertRes = await client.query(
      `INSERT INTO users (email, password_hash, full_name, role, is_active, email_verified_at)
       VALUES ($1, $2, $3, 'superadmin', true, now())
       ON CONFLICT (email) DO NOTHING
       RETURNING id, email, full_name, role;`,
      [email, passwordHash, fullName || 'Super Administrador'],
    );

    if (insertRes.rowCount === 0) {
      console.error(
        `[seed] ERROR: No se pudo crear el superadmin porque el correo ${email} ya existía.`,
      );
      process.exitCode = 1;
      return;
    }

    const created = insertRes.rows[0];
    console.log(
      `[seed] Primer superadmin creado correctamente: ${created.email} (id: ${created.id}, rol: ${created.role}).`,
    );
    console.log(
      '[seed] Recuerda eliminar SEED_ADMIN_EMAIL y SEED_ADMIN_PASSWORD del entorno tras esta ejecución única.',
    );
  } finally {
    await client.end();
  }
}

async function seedDevelopmentData() {
  const client = new Client({ connectionString: resolveDatabaseUrl() });
  await client.connect();

  try {
    console.log('[seed] Entorno de desarrollo: iniciando configuración de datos de prueba...');

    const devPassword = process.env.DEV_SEED_PASSWORD || '12345678';
    const passwordHash = await bcrypt.hash(devPassword, 12);

    const devUsers = [
      { email: 'estudiante@gmail.com', name: 'Estudiante Demo', role: 'estudiante' },
      { email: 'docente@gmail.com', name: 'Docente Demo', role: 'docente' },
      { email: 'administrador@gmail.com', name: 'Administrador Demo', role: 'admin' },
    ];

    const userIds = {};

    for (const u of devUsers) {
      const existing = await client.query(
        `SELECT id FROM users WHERE email = $1 LIMIT 1;`,
        [u.email],
      );
      if (existing.rowCount > 0) {
        userIds[u.role] = existing.rows[0].id;
        console.log(`[seed] Usuario existente conservado: ${u.email} (id: ${existing.rows[0].id})`);
      } else {
        const res = await client.query(
          `INSERT INTO users (email, password_hash, full_name, role, is_active, email_verified_at)
           VALUES ($1, $2, $3, $4, true, now())
           ON CONFLICT (email) DO NOTHING
           RETURNING id;`,
          [u.email, passwordHash, u.name, u.role],
        );
        if (res.rowCount > 0) {
          userIds[u.role] = res.rows[0].id;
          console.log(`[seed] Usuario creado: ${u.email} (rol: ${u.role}, id: ${res.rows[0].id})`);
        }
      }
    }

    const adminId = userIds['admin'];
    const docenteId = userIds['docente'];
    const estudianteId = userIds['estudiante'];
    if (!adminId || !docenteId || !estudianteId) return;

    // Video aprobado y video pendiente
    let videoId;
    const existingVideo = await client.query(
      `SELECT id FROM videos WHERE provider = 'youtube' AND provider_ref = 'dQw4w9WgXcQ' AND deleted_at IS NULL LIMIT 1`,
    );
    if (existingVideo.rowCount > 0) {
      videoId = existingVideo.rows[0].id;
    } else {
      const ins = await client.query(
        `INSERT INTO videos (title, provider, provider_ref, duration_seconds, uploaded_by, status)
         VALUES ('Clase Magistral de Demostración', 'youtube', 'dQw4w9WgXcQ', 213, $1, 'approved')
         RETURNING id;`,
        [docenteId],
      );
      videoId = ins.rows[0].id;
    }

    const existingPending = await client.query(
      `SELECT id FROM videos WHERE provider = 'youtube' AND provider_ref = 'jNQXAC9IVRw' AND deleted_at IS NULL LIMIT 1`,
    );
    if (existingPending.rowCount === 0) {
      await client.query(
        `INSERT INTO videos (title, provider, provider_ref, duration_seconds, uploaded_by, status)
         VALUES ('Taller Práctico Avanzado (En Revisión)', 'youtube', 'jNQXAC9IVRw', 19, $1, 'pending')`,
        [docenteId],
      );
    }

    // Curso Gratuito
    const freeCourseRes = await client.query(
      `INSERT INTO courses (title, slug, description, price, currency, status, min_watch_percentage, created_by)
       VALUES ('Excel Empresarial Básico', 'excel-empresarial-basico', 'Domina hojas de cálculo, fórmulas avanzadas y tablas dinámicas para el entorno corporativo.', 0, 'BOB', 'published', 85, $1)
       ON CONFLICT (slug) DO UPDATE
       SET updated_at = now()
       RETURNING id;`,
      [adminId],
    );
    const freeCourseId = freeCourseRes.rows[0].id;

    let freeModRes = await client.query(
      `SELECT id FROM modules WHERE course_id = $1 AND title = 'Módulo 1: Fundamentos de Excel' LIMIT 1`,
      [freeCourseId],
    );
    let freeModId;
    if (freeModRes.rowCount === 0) {
      const inserted = await client.query(
        `INSERT INTO modules (course_id, title, description, order_index)
         VALUES ($1, 'Módulo 1: Fundamentos de Excel', 'Entorno, celdas y funciones elementales', 1)
         RETURNING id;`,
        [freeCourseId],
      );
      freeModId = inserted.rows[0].id;
    } else {
      freeModId = freeModRes.rows[0].id;
    }

    const fl1Exists = await client.query(
      `SELECT id FROM lessons WHERE module_id = $1 AND order_index = 1 LIMIT 1`,
      [freeModId],
    );
    if (fl1Exists.rowCount === 0) {
      await client.query(
        `INSERT INTO lessons (module_id, video_id, title, description, order_index, status)
         VALUES ($1, $2, '01. Interfaz y conceptos básicos de Excel', 'Navegación general y tipos de datos', 1, 'published')`,
        [freeModId, videoId],
      );
    }

    const fl2Exists = await client.query(
      `SELECT id FROM lessons WHERE module_id = $1 AND order_index = 2 LIMIT 1`,
      [freeModId],
    );
    if (fl2Exists.rowCount === 0) {
      await client.query(
        `INSERT INTO lessons (module_id, video_id, title, description, order_index, status)
         VALUES ($1, $2, '02. Fórmulas y funciones fundamentales', 'Operaciones aritméticas y referencias relativas', 2, 'published')`,
        [freeModId, videoId],
      );
    }

    // Inscripción demo
    await client.query(
      `INSERT INTO enrollments (user_id, course_id, enrolled_by, status)
       VALUES ($1, $2, $3, 'active')
       ON CONFLICT (user_id, course_id) DO NOTHING;`,
      [estudianteId, freeCourseId, adminId],
    );

    console.log('[seed] Configuración de desarrollo completada exitosamente.');
  } finally {
    await client.end();
  }
}

async function main() {
  if (process.env.NODE_ENV === 'production') {
    await seedProductionSuperadmin();
  } else {
    await seedDevelopmentData();
  }
}

main().catch((err) => {
  console.error('[seed] Error:', err);
  process.exit(1);
});
