import {
  Injectable,
  Inject,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { Pool } from 'pg';
import { eq, and, isNull, sql } from 'drizzle-orm';
import { DRIZZLE_DB, PG_POOL, DrizzleDb } from '../database/database.provider';
import {
  courses,
  courseDocentes,
  modules,
  Course,
  Module as CourseModule,
} from '../database/schema/courses.schema';
import { users, User } from '../database/schema/users.schema';
import { lessons } from '../database/schema/lessons.schema';
import { videos } from '../database/schema/videos.schema';
import {
  CreateCourseDto,
  UpdateCourseDto,
  AssignDocenteDto,
  CreateModuleDto,
  UpdateModuleDto,
  CatalogQueryDto,
} from './dto/course.dto';

@Injectable()
export class CoursesService {
  constructor(
    @Inject(PG_POOL) private readonly pool: Pool,
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDb,
  ) {}
  // ─────────────────────────────────────────────────────────────
  // Helper: verifica propiedad de un curso.
  // Admins/superadmins siempre pasan; docentes deben ser creador o asignados.
  // ─────────────────────────────────────────────────────────────
  private async assertCourseOwner(courseId: number, user: User): Promise<void> {
    if (user.role === 'admin' || user.role === 'superadmin') return;

    const [course] = await this.db
      .select({ createdBy: courses.createdBy })
      .from(courses)
      .where(eq(courses.id, courseId))
      .limit(1);

    if (!course) {
      throw new NotFoundException(`Curso #${courseId} no encontrado`);
    }

    if (course.createdBy === user.id) return;

    const [assigned] = await this.db
      .select({ id: courseDocentes.id })
      .from(courseDocentes)
      .where(and(eq(courseDocentes.courseId, courseId), eq(courseDocentes.userId, user.id)))
      .limit(1);

    if (!assigned) {
      throw new ForbiddenException('No tienes permiso para modificar este curso');
    }
  }

  // Helper: dado un moduleId resuelve courseId y verifica propiedad.
  private async assertModuleOwner(moduleId: number, user: User): Promise<number> {
    const [mod] = await this.db
      .select({ id: modules.id, courseId: modules.courseId })
      .from(modules)
      .where(eq(modules.id, moduleId))
      .limit(1);

    if (!mod) {
      throw new NotFoundException(`Módulo #${moduleId} no encontrado`);
    }

    await this.assertCourseOwner(mod.courseId, user);
    return mod.courseId;
  }


  /**
   * Listar cursos públicos o todos (según rol)
   */
  /**
   * Catálogo público de cursos publicados
   * Soporta búsqueda por término (título, descripción, temática o nombre del docente)
   * y filtro por tipo de precio ('all', 'free', 'paid')
   */
  async findCatalog(query: CatalogQueryDto) {
    const { search, priceType } = query;

    let sql = `
      SELECT 
        c.id,
        c.title,
        c.slug,
        c.description,
        c.category,
        c.thumbnail_url as "thumbnailUrl",
        c.price,
        c.currency,
        c.status,
        c.min_watch_percentage as "minWatchPercentage",
        c.created_by as "createdBy",
        c.created_at as "createdAt",
        c.updated_at as "updatedAt",
        COALESCE(u.full_name, 'Docente Certificado') AS "teacherName",
        COUNT(DISTINCT l.id) FILTER (WHERE l.deleted_at IS NULL AND m.deleted_at IS NULL)::int AS "lessonsCount"
      FROM courses c
      LEFT JOIN users u ON u.id = c.created_by
      LEFT JOIN modules m ON m.course_id = c.id AND m.deleted_at IS NULL
      LEFT JOIN lessons l ON l.module_id = m.id AND l.deleted_at IS NULL
      WHERE c.status = 'published'
    `;

    const params: any[] = [];
    let paramIndex = 1;

    // Filtro por búsqueda de texto
    if (search && search.trim().length > 0) {
      const term = `%${search.trim()}%`;
      sql += ` AND (c.title ILIKE $${paramIndex} OR c.description ILIKE $${paramIndex} OR c.category ILIKE $${paramIndex} OR u.full_name ILIKE $${paramIndex})`;
      params.push(term);
      paramIndex++;
    }

    // Filtro por tipo de precio
    if (priceType === 'free') {
      sql += ` AND CAST(c.price AS numeric) = 0`;
    } else if (priceType === 'paid') {
      sql += ` AND CAST(c.price AS numeric) > 0`;
    }

    sql += `
      GROUP BY c.id, u.full_name
      ORDER BY c.created_at DESC
    `;

    const result = await this.pool.query(sql, params);
    return result.rows.map((row) => ({
      ...row,
      id: Number(row.id),
      createdBy: Number(row.createdBy),
      minWatchPercentage: Number(row.minWatchPercentage),
      lessonsCount: Number(row.lessonsCount) || 0,
    }));
  }

  async findAll(publishedOnly = true) {
    if (publishedOnly) {
      return this.db.select().from(courses).where(eq(courses.status, 'published'));
    }
    return this.db.select().from(courses);
  }

  /**
   * Listar cursos gestionados por el docente o todos si es admin/superadmin
   * Incluye el conteo de módulos y lecciones activas
   */
  async findTeacherCourses(user: User) {
    const isStaffAdmin = user.role === 'admin' || user.role === 'superadmin';

    let query = `
      SELECT 
        c.id,
        c.title,
        c.slug,
        c.description,
        c.category,
        c.thumbnail_url as "thumbnailUrl",
        c.price,
        c.currency,
        c.status,
        c.min_watch_percentage as "minWatchPercentage",
        c.created_by as "createdBy",
        c.created_at as "createdAt",
        c.updated_at as "updatedAt",
        COUNT(DISTINCT m.id) FILTER (WHERE m.deleted_at IS NULL)::int AS "modulesCount",
        COUNT(DISTINCT l.id) FILTER (WHERE l.deleted_at IS NULL AND m.deleted_at IS NULL)::int AS "lessonsCount"
      FROM courses c
      LEFT JOIN modules m ON m.course_id = c.id AND m.deleted_at IS NULL
      LEFT JOIN lessons l ON l.module_id = m.id AND l.deleted_at IS NULL
    `;

    const params: any[] = [];

    if (!isStaffAdmin) {
      query += `
        WHERE (c.created_by = $1 OR c.id IN (SELECT course_id FROM course_docentes WHERE user_id = $1))
      `;
      params.push(user.id);
    }

    query += `
      GROUP BY c.id
      ORDER BY c.created_at DESC;
    `;

    const result = await this.pool.query(query, params);
    return result.rows.map((row) => ({
      ...row,
      id: Number(row.id),
      createdBy: Number(row.createdBy),
      minWatchPercentage: Number(row.minWatchPercentage),
      modulesCount: Number(row.modulesCount) || 0,
      lessonsCount: Number(row.lessonsCount) || 0,
    }));
  }

  /**
   * Obtener curso por Slug o ID con sus módulos activos
   * Permite incluir borradores si allowDraft = true (para vista docente/admin)
   */
  async findBySlug(slug: string, allowDraft = false) {
    const condition = allowDraft
      ? eq(courses.slug, slug)
      : and(eq(courses.slug, slug), eq(courses.status, 'published'));

    const [course] = await this.db
      .select()
      .from(courses)
      .where(condition)
      .limit(1);

    if (!course) {
      throw new NotFoundException(`Curso con slug '${slug}' no encontrado o no disponible`);
    }

    const courseModules = await this.db
      .select()
      .from(modules)
      .where(and(eq(modules.courseId, course.id), isNull(modules.deletedAt)))
      .orderBy(modules.orderIndex);

    // Obtener lecciones (públicas o con borrador si allowDraft) sin providerRef
    const modulesWithLessons = await Promise.all(
      courseModules.map(async (mod) => {
        const modLessons = await this.getModuleLessons(mod.id, allowDraft);
        return {
          ...mod,
          lessons: modLessons,
        };
      })
    );

    return {
      ...course,
      modules: modulesWithLessons,
    };
  }

  private async getModuleLessons(moduleId: number, includeDraft = false) {
    const conditions = [
      eq(lessons.moduleId, moduleId),
      isNull(lessons.deletedAt),
    ];

    if (!includeDraft) {
      conditions.push(eq(lessons.status, 'published'));
    }

    const rows = await this.db
      .select({
        id: lessons.id,
        title: lessons.title,
        orderIndex: lessons.orderIndex,
        status: lessons.status,
        isFreePreview: lessons.isFreePreview,
        videoDurationSeconds: videos.durationSeconds,
        videoStatus: videos.status,
        videoProviderRef: videos.providerRef,
      })
      .from(lessons)
      .leftJoin(videos, eq(lessons.videoId, videos.id))
      .where(and(...conditions))
      .orderBy(lessons.orderIndex);

    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      orderIndex: r.orderIndex,
      status: r.status,
      isFreePreview: Boolean(r.isFreePreview),
      previewAvailable: Boolean(
        r.isFreePreview &&
          r.status === 'published' &&
          r.videoStatus === 'approved' &&
          r.videoProviderRef,
      ),
      videoDurationSeconds: r.videoDurationSeconds,
    }));
  }

  /**
   * Vista previa gratuita pública de una única lección:
   * solo devuelve datos si el curso está publicado, la lección está publicada
   * y marcada como vista previa gratuita, y su video está aprobado.
   */
  async getPublicLessonPreview(slug: string, lessonId: number) {
    const res = await this.pool.query(
      `SELECT l.id,
              l.title,
              l.description,
              l.is_free_preview as "isFreePreview",
              c.title as "courseTitle",
              c.slug as "courseSlug",
              v.provider,
              v.provider_ref as "providerRef",
              v.duration_seconds as "durationSeconds"
       FROM lessons l
       JOIN modules m ON m.id = l.module_id AND m.deleted_at IS NULL
       JOIN courses c ON c.id = m.course_id AND c.deleted_at IS NULL
       JOIN videos v ON v.id = l.video_id AND v.deleted_at IS NULL
       WHERE c.slug = $1
         AND c.status = 'published'
         AND l.id = $2
         AND l.deleted_at IS NULL
         AND l.status = 'published'
         AND l.is_free_preview = true
         AND v.status = 'approved'
         AND v.provider_ref IS NOT NULL
       LIMIT 1;`,
      [slug, lessonId],
    );

    if (res.rowCount === 0) {
      throw new NotFoundException('Vista previa gratuita no disponible para esta lección');
    }

    const row = res.rows[0];
    return {
      courseTitle: row.courseTitle,
      courseSlug: row.courseSlug,
      lesson: {
        id: Number(row.id),
        title: row.title,
        description: row.description || null,
        isFreePreview: true,
        video: {
          provider: row.provider,
          providerRef: row.providerRef,
          durationSeconds: row.durationSeconds ? Number(row.durationSeconds) : null,
        },
      },
    };
  }

  /**
   * Crear un nuevo curso
   */
  async create(dto: CreateCourseDto, creatorId: number, userRole?: string) {
    const existing = await this.db
      .select({ id: courses.id })
      .from(courses)
      .where(eq(courses.slug, dto.slug as string))
      .limit(1);

    if (existing.length > 0) {
      throw new ConflictException(`El slug '${dto.slug}' ya está en uso`);
    }

    const [newCourse] = await this.db
      .insert(courses)
      .values({
        title: dto.title,
        slug: dto.slug,
        description: dto.description,
        category: dto.category,
        thumbnailUrl: dto.thumbnailUrl,
        price: String(dto.price ?? 0),
        currency: dto.currency,
        status: dto.status,
        minWatchPercentage: dto.minWatchPercentage,
        createdBy: creatorId,
      })
      .returning();

    // Si quien lo crea es docente, también lo asignamos en course_docentes
    if (userRole === 'docente') {
      await this.db
        .insert(courseDocentes)
        .values({
          courseId: newCourse.id,
          userId: creatorId,
        })
        .onConflictDoNothing();
    }

    return newCourse;
  }

  /**
   * Actualizar curso
   */
  async update(id: number, dto: UpdateCourseDto, user?: User) {
    const [existing] = await this.db.select().from(courses).where(eq(courses.id, id)).limit(1);
    if (!existing) {
      throw new NotFoundException(`Curso #${id} no encontrado`);
    }

    if (user && user.role === 'docente') {
      const isCreator = existing.createdBy === user.id;
      if (!isCreator) {
        const [assigned] = await this.db
          .select()
          .from(courseDocentes)
          .where(and(eq(courseDocentes.courseId, id), eq(courseDocentes.userId, user.id)))
          .limit(1);

        if (!assigned) {
          throw new ForbiddenException('No tienes permiso para modificar este curso');
        }
      }
    }

    // Si se intenta publicar, validar checklist en el backend (docentes)
    if (dto.status === 'published' && existing.status !== 'published') {
      if (user && user.role === 'docente') {
        const checklist = await this.getPublishChecklist(id, user);
        if (!checklist.canPublish) {
          throw new BadRequestException(
            'El curso no cumple los requisitos para publicarse. Revisa el checklist.',
          );
        }
      }
    }

    if (dto.slug && dto.slug !== existing.slug) {
      const slugExists = await this.db
        .select({ id: courses.id })
        .from(courses)
        .where(eq(courses.slug, dto.slug as string))
        .limit(1);
      if (slugExists.length > 0) {
        throw new ConflictException(`El slug '${dto.slug}' ya está en uso`);
      }
    }

    const [updated] = await this.db
      .update(courses)
      .set({
        ...dto,
        price: dto.price !== undefined ? String(dto.price) : undefined,
        updatedAt: new Date(),
      })
      .where(eq(courses.id, id))
      .returning();

    return updated;
  }

  /**
   * Regla de negocio: course_docentes.user_id debe tener users.role = 'docente'
   */
  async assignDocente(courseId: number, dto: AssignDocenteDto) {
    const [user] = await this.db.select().from(users).where(eq(users.id, dto.userId)).limit(1);
    if (!user) {
      throw new NotFoundException('Docente no encontrado');
    }

    if (user.role !== 'docente') {
      throw new BadRequestException('El usuario asignado debe tener el rol de docente');
    }

    const [assignment] = await this.db
      .insert(courseDocentes)
      .values({
        courseId,
        userId: dto.userId,
      })
      .onConflictDoNothing()
      .returning();

    return assignment || { message: 'El docente ya estaba asignado a este curso' };
  }

  /**
   * Crear módulo para un curso
   */
  async createModule(courseId: number, dto: CreateModuleDto, user: User) {
    await this.assertCourseOwner(courseId, user);

    const [newModule] = await this.db
      .insert(modules)
      .values({
        courseId,
        title: dto.title,
        description: dto.description,
        orderIndex: dto.orderIndex,
      })
      .returning();

    return newModule;
  }

  /**
   * Obtener temario completo del curso para constructor y edición
   */
  async getCourseCurriculum(courseId: number, user: User) {
    const [course] = await this.db
      .select()
      .from(courses)
      .where(eq(courses.id, courseId))
      .limit(1);

    if (!course) {
      throw new NotFoundException(`Curso #${courseId} no encontrado`);
    }

    await this.assertCourseOwner(courseId, user);

    const courseModules = await this.db
      .select()
      .from(modules)
      .where(and(eq(modules.courseId, course.id), isNull(modules.deletedAt)))
      .orderBy(modules.orderIndex);

    const modulesWithLessons = await Promise.all(
      courseModules.map(async (mod) => {
        const rows = await this.pool.query(
          `SELECT l.id, l.module_id as "moduleId", l.title, l.description, l.order_index as "orderIndex",
                  l.status, l.is_free_preview as "isFreePreview", l.video_id as "videoId", l.study_material_url as "studyMaterialUrl",
                  l.study_material_content as "studyMaterialContent", l.created_at as "createdAt",
                  v.provider, v.provider_ref as "providerRef", v.duration_seconds as "durationSeconds",
                  v.status as "videoStatus", v.title as "videoTitle", v.rejection_reason as "rejectionReason"
           FROM lessons l
           LEFT JOIN videos v ON v.id = l.video_id
           WHERE l.module_id = $1 AND l.deleted_at IS NULL
           ORDER BY l.order_index ASC;`,
          [mod.id],
        );

        return {
          id: Number(mod.id),
          courseId: Number(mod.courseId),
          title: mod.title,
          description: mod.description,
          orderIndex: mod.orderIndex,
          lessons: rows.rows.map((r) => ({
            id: Number(r.id),
            moduleId: Number(r.moduleId),
            title: r.title,
            description: r.description,
            orderIndex: Number(r.orderIndex),
            status: r.status,
            isFreePreview: Boolean(r.isFreePreview),
            videoId: r.videoId ? Number(r.videoId) : null,
            studyMaterialUrl: r.studyMaterialUrl || null,
            studyMaterialContent: r.studyMaterialContent || null,
            video: r.videoId
              ? {
                  id: Number(r.videoId),
                  provider: r.provider,
                  providerRef: r.providerRef,
                  durationSeconds: r.durationSeconds,
                  status: r.videoStatus,
                  title: r.videoTitle, rejectionReason: r.rejectionReason,
                }
              : null,
          })),
        };
      }),
    );

    return {
      course: {
        id: Number(course.id),
        title: course.title,
        slug: course.slug,
        status: course.status,
      },
      modules: modulesWithLessons,
    };
  }

  /**
   * Actualizar módulo
   */
  async updateModule(moduleId: number, dto: UpdateModuleDto, user: User) {
    await this.assertModuleOwner(moduleId, user);
    const [mod] = await this.db.select().from(modules).where(eq(modules.id, moduleId)).limit(1);
    if (!mod) {
      throw new NotFoundException(`Módulo #${moduleId} no encontrado`);
    }

    const [updated] = await this.db
      .update(modules)
      .set({
        ...dto,
        updatedAt: new Date(),
      })
      .where(eq(modules.id, moduleId))
      .returning();

    return updated;
  }

  /**
   * Eliminar suavemente un módulo y sus lecciones
   */
  async deleteModule(moduleId: number, user: User) {
    await this.assertModuleOwner(moduleId, user);
    const [mod] = await this.db.select().from(modules).where(eq(modules.id, moduleId)).limit(1);
    if (!mod) {
      throw new NotFoundException(`Módulo #${moduleId} no encontrado`);
    }

    const now = new Date();
    const [deleted] = await this.db
      .update(modules)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(modules.id, moduleId))
      .returning();

    await this.db
      .update(lessons)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(lessons.moduleId, moduleId));

    return deleted;
  }

  /**
   * Reordenar módulos de un curso
   */
  async reorderModules(courseId: number, moduleIds: number[], user: User) {
    await this.assertCourseOwner(courseId, user);
    for (let i = 0; i < moduleIds.length; i++) {
      await this.db
        .update(modules)
        .set({
          orderIndex: i + 1,
          updatedAt: new Date(),
        })
        .where(and(eq(modules.id, moduleIds[i]), eq(modules.courseId, courseId)));
    }
    return { success: true, count: moduleIds.length };
  }

  /**
   * Listar cursos inscritos del estudiante con progreso global
   */
  async findMyEnrolledCourses(userId: number) {
    const userEnrollments = await this.pool.query(
      `SELECT e.id as enrollment_id, e.status as enrollment_status, e.created_at, e.completed_at,
              c.id as course_id, c.title as course_title, c.slug as course_slug,
              c.thumbnail_url, c.description, c.price, c.currency,
              count(DISTINCT l.id)::int as total_lessons,
              count(DISTINCT CASE WHEN lp.is_completed = true THEN lp.lesson_id END)::int as completed_lessons,
              (
                SELECT lp2.lesson_id
                FROM lesson_progress lp2
                JOIN lessons l2 ON l2.id = lp2.lesson_id
                WHERE lp2.enrollment_id = e.id AND l2.deleted_at IS NULL AND l2.status = 'published'
                ORDER BY lp2.updated_at DESC
                LIMIT 1
              ) as last_lesson_id,
              (
                SELECT l2.title
                FROM lesson_progress lp2
                JOIN lessons l2 ON l2.id = lp2.lesson_id
                WHERE lp2.enrollment_id = e.id AND l2.deleted_at IS NULL AND l2.status = 'published'
                ORDER BY lp2.updated_at DESC
                LIMIT 1
              ) as last_lesson_title,
              (
                SELECT l3.id
                FROM lessons l3
                JOIN modules m3 ON m3.id = l3.module_id
                WHERE m3.course_id = c.id AND m3.deleted_at IS NULL AND l3.deleted_at IS NULL AND l3.status = 'published'
                ORDER BY m3.order_index ASC, l3.order_index ASC
                LIMIT 1
              ) as first_lesson_id,
              (
                SELECT l3.title
                FROM lessons l3
                JOIN modules m3 ON m3.id = l3.module_id
                WHERE m3.course_id = c.id AND m3.deleted_at IS NULL AND l3.deleted_at IS NULL AND l3.status = 'published'
                ORDER BY m3.order_index ASC, l3.order_index ASC
                LIMIT 1
              ) as first_lesson_title
       FROM enrollments e
       JOIN courses c ON c.id = e.course_id
       LEFT JOIN modules m ON m.course_id = c.id AND m.deleted_at IS NULL
       LEFT JOIN lessons l ON l.module_id = m.id AND l.status = 'published' AND l.deleted_at IS NULL
       LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.enrollment_id = e.id
       WHERE e.user_id = $1 AND e.status != 'cancelled'
       GROUP BY e.id, c.id
       ORDER BY e.created_at DESC;`,
      [userId],
    );

    return userEnrollments.rows.map((row) => {
      const total = Number(row.total_lessons) || 0;
      const completed = Number(row.completed_lessons) || 0;
      const progressPercentage = total > 0 ? Math.round((completed / total) * 100) : 0;
      const resumeLessonId = row.last_lesson_id
        ? Number(row.last_lesson_id)
        : row.first_lesson_id
        ? Number(row.first_lesson_id)
        : null;
      const resumeLessonTitle = row.last_lesson_title || row.first_lesson_title || null;
      return {
        enrollmentId: Number(row.enrollment_id),
        status: row.enrollment_status,
        createdAt: row.created_at,
        completedAt: row.completed_at,
        courseId: Number(row.course_id),
        title: row.course_title,
        slug: row.course_slug,
        thumbnailUrl: row.thumbnail_url,
        description: row.description,
        price: row.price,
        currency: row.currency,
        totalLessons: total,
        completedLessons: completed,
        progressPercentage,
        resumeLessonId,
        resumeLessonTitle,
      };
    });
  }

  /**
   * Obtener estructura del aula virtual (classroom) con candados secuenciales y progreso real
   */
  async getClassroom(slug: string, userId: number) {
    const [course] = await this.db
      .select()
      .from(courses)
      .where(eq(courses.slug, slug))
      .limit(1);

    if (!course) {
      throw new NotFoundException(`Curso con slug '${slug}' no encontrado`);
    }

    // Verificar inscripción activa o completada
    const enrollRes = await this.pool.query(
      `SELECT id, status, completed_at
       FROM enrollments
       WHERE user_id = $1 AND course_id = $2 AND status != 'cancelled'
       ORDER BY created_at DESC
       LIMIT 1;`,
      [userId, course.id],
    );

    if (enrollRes.rowCount === 0) {
      throw new ForbiddenException('No tienes una inscripción activa a este curso');
    }

    const enrollment = enrollRes.rows[0];

    // Obtener módulos del curso
    const courseModules = await this.db
      .select()
      .from(modules)
      .where(and(eq(modules.courseId, course.id), isNull(modules.deletedAt)))
      .orderBy(modules.orderIndex);

    let totalPublishedLessons = 0;
    let completedLessonsCount = 0;
    let previousModulesBlocked = false;

    const classroomModules = [];

    for (let i = 0; i < courseModules.length; i++) {
      const mod = courseModules[i];

      // Determinar si este módulo está bloqueado
      const isLocked = previousModulesBlocked;

      // Obtener lecciones publicadas del módulo
      const lessonsRes = await this.pool.query(
        `SELECT l.id, l.title, l.description, l.order_index, l.status, l.video_id,
                l.study_material_url, l.study_material_content,
                v.provider_ref, v.duration_seconds,
                lp.id as progress_id, lp.is_completed, lp.last_position_seconds,
                cardinality(lp.watched_blocks) as watched_blocks_count,
                ceil(v.duration_seconds / 10.0)::int as total_blocks
         FROM lessons l
         LEFT JOIN videos v ON v.id = l.video_id
         LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.enrollment_id = $1
         WHERE l.module_id = $2 AND l.status = 'published' AND l.deleted_at IS NULL
         ORDER BY l.order_index ASC;`,
        [enrollment.id, mod.id],
      );

      let moduleHasPendingLesson = false;

      const moduleLessons = lessonsRes.rows.map((row) => {
        totalPublishedLessons++;
        const isLessonCompleted = Boolean(row.is_completed);
        if (isLessonCompleted) {
          completedLessonsCount++;
        } else {
          moduleHasPendingLesson = true;
        }

        const totalBlocks = Number(row.total_blocks) || 0;
        const watchedCount = Number(row.watched_blocks_count) || 0;
        const currentWatchPercentage =
          totalBlocks > 0 ? Math.min(100, Math.round((watchedCount / totalBlocks) * 100)) : 0;

        return {
          id: Number(row.id),
          title: row.title,
          description: row.description,
          orderIndex: row.order_index,
          isLocked,
          isCompleted: isLessonCompleted,
          progressId: row.progress_id ? Number(row.progress_id) : null,
          currentWatchPercentage,
          lastPositionSeconds: row.last_position_seconds || 0,
          studyMaterialUrl: row.study_material_url || null,
          studyMaterialContent: row.study_material_content || null,
          video: row.video_id
            ? {
                id: Number(row.video_id),
                providerRef: isLocked ? null : row.provider_ref,
                durationSeconds: row.duration_seconds,
              }
            : null,
        };
      });

      // Si este módulo tiene lecciones pendientes, los siguientes módulos estarán bloqueados
      if (moduleHasPendingLesson) {
        previousModulesBlocked = true;
      }

      classroomModules.push({
        id: Number(mod.id),
        title: mod.title,
        description: mod.description,
        orderIndex: mod.orderIndex,
        isLocked,
        lessons: moduleLessons,
      });
    }

    const overallPercentage =
      totalPublishedLessons > 0
        ? Math.min(100, Math.round((completedLessonsCount / totalPublishedLessons) * 100))
        : 0;

    return {
      course: {
        id: Number(course.id),
        title: course.title,
        slug: course.slug,
        description: course.description,
        minWatchPercentage: course.minWatchPercentage,
      },
      enrollment: {
        id: Number(enrollment.id),
        status: enrollment.status,
        completedAt: enrollment.completed_at,
      },
      overallProgress: {
        totalLessons: totalPublishedLessons,
        completedLessons: completedLessonsCount,
        percentage: overallPercentage,
      },
      modules: classroomModules,
    };
  }

  /**
   * Obtiene la lista de verificación (checklist) para publicar un curso.
   * Requisitos V1.5:
   * 1. Título definido (>= 3 caracteres)
   * 2. Portada (thumbnailUrl no vacía)
   * 3. Al menos 1 módulo no eliminado
   * 4. Cada lección no eliminada debe tener un video asociado con status = 'approved'
   */
  async getPublishChecklist(courseId: number, user: User) {
    const [course] = await this.db.select().from(courses).where(eq(courses.id, courseId)).limit(1);
    if (!course) {
      throw new NotFoundException(`Curso #${courseId} no encontrado`);
    }

    await this.assertCourseOwner(courseId, user);

    // 1. Título
    const hasTitle = Boolean(course.title && course.title.trim().length >= 3);

    // 2. Portada
    const hasThumbnail = Boolean(course.thumbnailUrl && course.thumbnailUrl.trim().length > 0);

    // 3. Al menos 1 módulo
    const activeModules = await this.db
      .select({ id: modules.id, title: modules.title })
      .from(modules)
      .where(and(eq(modules.courseId, courseId), isNull(modules.deletedAt)));
    const modulesCount = activeModules.length;
    const hasModules = modulesCount >= 1;

    // 4. Cada lección con video aprobado o material de estudio/grabación, y al menos una publicada
    const lessonRows = await this.pool.query(
      `SELECT l.id, l.title as "lessonTitle", l.video_id as "videoId", l.status as "lessonStatus",
              l.study_material_url as "studyMaterialUrl", l.study_material_content as "studyMaterialContent",
              m.title as "moduleTitle",
              v.status as "videoStatus", v.title as "videoTitle", v.rejection_reason as "rejectionReason"
       FROM lessons l
       JOIN modules m ON m.id = l.module_id
       LEFT JOIN videos v ON v.id = l.video_id
       WHERE m.course_id = $1 AND m.deleted_at IS NULL AND l.deleted_at IS NULL
       ORDER BY m.order_index ASC, l.order_index ASC;`,
      [courseId],
    );

    const totalLessons = lessonRows.rowCount || 0;
    const lessonIssues: string[] = [];
    let approvedVideosCount = 0;
    let publishedLessonsCount = 0;

    if (totalLessons === 0) {
      lessonIssues.push('El curso debe tener al menos una lección');
    } else {
      for (const row of lessonRows.rows) {
        if (row.lessonStatus === 'published') {
          publishedLessonsCount++;
        }
        const hasContentOrUrl = Boolean(
          (row.studyMaterialUrl && row.studyMaterialUrl.trim()) ||
          (row.studyMaterialContent && row.studyMaterialContent.trim())
        );

        if (!row.videoId && !hasContentOrUrl) {
          lessonIssues.push(`"${row.lessonTitle}" (${row.moduleTitle}): No tiene video ni material de estudio/grabación asignado`);
        } else if (row.videoId && row.videoStatus !== 'approved') {
          if (row.videoStatus === 'rejected') {
            lessonIssues.push(`"${row.lessonTitle}": Video rechazado (${row.rejectionReason || 'No cumple requisitos'})`);
          } else {
            lessonIssues.push(`"${row.lessonTitle}": Video pendiente de aprobación por el admin`);
          }
        } else {
          approvedVideosCount++;
        }
      }

      if (publishedLessonsCount === 0) {
        lessonIssues.push('El curso debe tener al menos una lección con estado publicado (actualmente todas están en borrador)');
      }
    }

    const hasApprovedLessons = totalLessons > 0 && publishedLessonsCount > 0 && lessonIssues.length === 0;
    const canPublish = hasTitle && hasThumbnail && hasModules && hasApprovedLessons;

    return {
      canPublish,
      course: {
        id: course.id,
        title: course.title,
        status: course.status,
      },
      checklist: {
        title: {
          passed: hasTitle,
          label: 'Título del curso definido',
          message: hasTitle ? course.title : 'El título debe tener al menos 3 caracteres',
        },
        thumbnail: {
          passed: hasThumbnail,
          label: 'Portada del curso asignada',
          message: hasThumbnail ? 'Portada configurada correctamente' : 'Falta asignar una imagen de portada',
        },
        modules: {
          passed: hasModules,
          count: modulesCount,
          label: 'Al menos 1 módulo temático',
          message: hasModules ? `${modulesCount} módulo(s) configurado(s)` : 'Debes crear al menos 1 módulo',
        },
        lessons: {
          passed: hasApprovedLessons,
          totalLessons,
          publishedLessonsCount,
          approvedVideosCount,
          issues: lessonIssues,
          label: 'Lecciones publicadas y con video aprobado',
          message:
            hasApprovedLessons
              ? `El curso cuenta con ${publishedLessonsCount} lección(es) publicada(s) y videos aprobados`
              : totalLessons === 0
              ? 'Debes añadir al menos una lección con video aprobado'
              : publishedLessonsCount === 0
              ? 'Debes publicar al menos una lección'
              : `${lessonIssues.length} asunto(s) pendiente(s) en lecciones`,
        },
      },
    };
  }
}