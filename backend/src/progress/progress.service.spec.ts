import { Test, TestingModule } from '@nestjs/testing';
import { ProgressService } from './progress.service';
import { PG_POOL, DRIZZLE_DB } from '../database/database.provider';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';

describe('ProgressService', () => {
  let service: ProgressService;
  let mockPool: { query: jest.Mock };
  let mockDb: any;

  beforeEach(async () => {
    mockPool = {
      query: jest.fn(),
    };
    mockDb = {
      select: jest.fn().mockReturnThis(),
      from: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      limit: jest.fn(),
      insert: jest.fn().mockReturnThis(),
      values: jest.fn().mockReturnThis(),
      returning: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProgressService,
        { provide: PG_POOL, useValue: mockPool },
        { provide: DRIZZLE_DB, useValue: mockDb },
      ],
    }).compile();

    service = module.get<ProgressService>(ProgressService);
  });

  describe('handleHeartbeat', () => {
    it('debe rechazar el latido si el progreso no existe', async () => {
      mockPool.query.mockResolvedValueOnce({ rowCount: 0, rows: [] });

      await expect(
        service.handleHeartbeat({ progressId: 99, currentPositionSeconds: 10 }, 1),
      ).rejects.toThrow(NotFoundException);
    });

    it('debe rechazar el latido si el usuario no es el dueño', async () => {
      mockPool.query.mockResolvedValueOnce({
        rowCount: 1,
        rows: [
          {
            user_id: 2, // Otro usuario
            enrollment_id: 10,
            enrollment_status: 'active',
            lesson_status: 'published',
            module_order: 1,
            course_id: 5,
          },
        ],
      });

      await expect(
        service.handleHeartbeat({ progressId: 1, currentPositionSeconds: 10 }, 1),
      ).rejects.toThrow(ForbiddenException);
    });

    it('debe ignorar el latido si el rate limit de 5s no se cumple (0 filas afectadas en Query D)', async () => {
      // 1. owner check
      mockPool.query.mockResolvedValueOnce({
        rowCount: 1,
        rows: [
          {
            user_id: 1,
            enrollment_id: 10,
            enrollment_status: 'active',
            lesson_status: 'published',
            module_order: 1,
            course_id: 5,
          },
        ],
      });
      // 2. prevModulesRes check
      mockPool.query.mockResolvedValueOnce({ rowCount: 0, rows: [] });
      // 3. queryD (Heartbeat atómico con rate-limit de 5 segundos) -> 0 filas actualizadas
      mockPool.query.mockResolvedValueOnce({ rowCount: 0, rows: [] });

      const result = await service.handleHeartbeat(
        { progressId: 1, currentPositionSeconds: 12 },
        1,
      );

      expect(result.accepted).toBe(false);
      expect(result.message).toContain('Latido ignorado');
    });

    it('debe aceptar rango de bloques (reproducción 2x) y registrar completitud al alcanzar el umbral', async () => {
      // 1. owner check
      mockPool.query.mockResolvedValueOnce({
        rowCount: 1,
        rows: [
          {
            user_id: 1,
            enrollment_id: 10,
            enrollment_status: 'active',
            lesson_status: 'published',
            module_order: 1,
            course_id: 5,
          },
        ],
      });
      // 2. prevModulesRes check
      mockPool.query.mockResolvedValueOnce({ rowCount: 0, rows: [] });
      // 3. queryD -> aceptado
      mockPool.query.mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 1 }] });
      // 4. queryB -> evaluado como completado (cardinality >= min_watch_percentage)
      mockPool.query.mockResolvedValueOnce({
        rowCount: 1,
        rows: [
          {
            watched_count: 9,
            total_blocks: 10,
            min_watch_percentage: 85,
            is_completed: true,
            already_completed: false,
          },
        ],
      });
      // 5. UPDATE lesson_progress SET is_completed = true ...
      mockPool.query.mockResolvedValueOnce({ rowCount: 1, rows: [] });
      // 6. queryF -> verificar si completó todo el curso (course_completed: true)
      mockPool.query.mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ course_completed: true }],
      });
      // 7. UPDATE enrollments SET status = 'completed' ...
      mockPool.query.mockResolvedValueOnce({ rowCount: 1, rows: [] });

      const result = await service.handleHeartbeat(
        {
          progressId: 1,
          currentPositionSeconds: 90,
          blocks: [7, 8], // Soporte de rango para 2x
        },
        1,
      );

      expect(result.accepted).toBe(true);
      expect(result.isCompleted).toBe(true);
      expect(result.courseCompleted).toBe(true);
    });
  });

  describe('getOrCreateProgress', () => {
    it('debe lanzar ForbiddenException si no existe inscripción para el curso', async () => {
      mockPool.query.mockResolvedValueOnce({ rowCount: 0, rows: [] });

      await expect(service.getOrCreateProgress(1, 10)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('progreso seguro (límites de latido y completitud)', () => {
    it('debe calcular maxAllowedBlocks = min(6, ceil(segundos * 2 / 10) + 1)', () => {
      const now = 1_700_000_120_000;
      expect(service.calculateMaxAllowedBlocks(null, now)).toBe(2);
      expect(service.calculateMaxAllowedBlocks(new Date(now - 6_000), now)).toBe(3);
      expect(service.calculateMaxAllowedBlocks(new Date(now - 12_000), now)).toBe(4);
      expect(service.calculateMaxAllowedBlocks(new Date(now - 120_000), now)).toBe(6);
    });

    it('debe limitar el latido a ceil(segundos * 2 / 10) + 1 bloques cercanos y con tope 6', async () => {
      // Caso 1: 6s desde último latido => máx 3 bloques cercanos a posición 100s (bloque 10)
      mockPool.query
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [
            {
              user_id: 1,
              enrollment_id: 10,
              enrollment_status: 'active',
              lesson_status: 'published',
              module_order: 1,
              course_id: 5,
              last_heartbeat_at: new Date(Date.now() - 6_000),
            },
          ],
        })
        .mockResolvedValueOnce({ rowCount: 0, rows: [] }) // prevModules
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 1 }] }) // Query D
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [
            {
              watched_count: 5,
              total_blocks: 20,
              min_watch_percentage: 85,
              is_completed: false,
              already_completed: false,
            },
          ],
        }) // Query B
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ course_completed: false }] }); // Query F

      await service.handleHeartbeat(
        {
          progressId: 1,
          currentPositionSeconds: 100,
          blocks: [0, 1, 2, 7, 8, 9, 10, 18],
        },
        1,
      );

      const queryDCall = mockPool.query.mock.calls[2];
      expect(queryDCall[1][1]).toEqual([8, 9, 10]);

      // Caso 2: 120s desde último latido => tope 6 bloques cercanos aunque envíe 15 bloques
      mockPool.query.mockReset();
      mockPool.query
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [
            {
              user_id: 1,
              enrollment_id: 10,
              enrollment_status: 'active',
              lesson_status: 'published',
              module_order: 1,
              course_id: 5,
              last_heartbeat_at: new Date(Date.now() - 120_000),
            },
          ],
        })
        .mockResolvedValueOnce({ rowCount: 0, rows: [] })
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 1 }] })
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [
            {
              watched_count: 10,
              total_blocks: 20,
              min_watch_percentage: 85,
              is_completed: false,
              already_completed: false,
            },
          ],
        })
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ course_completed: false }] });

      await service.handleHeartbeat(
        {
          progressId: 1,
          currentPositionSeconds: 120,
          blocks: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        },
        1,
      );

      const queryDCall2 = mockPool.query.mock.calls[2];
      expect(queryDCall2[1][1]).toHaveLength(6);
      expect(queryDCall2[1][1]).toEqual([7, 8, 9, 10, 11, 12]);
    });

    it('debe rechazar el latido si todos los bloques están lejos de la posición actual', async () => {
      mockPool.query
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [
            {
              user_id: 1,
              enrollment_id: 10,
              enrollment_status: 'active',
              lesson_status: 'published',
              module_order: 1,
              course_id: 5,
              last_heartbeat_at: new Date(Date.now() - 10_000),
            },
          ],
        })
        .mockResolvedValueOnce({ rowCount: 0, rows: [] });

      const result = await service.handleHeartbeat(
        {
          progressId: 1,
          currentPositionSeconds: 20, // bloque 2
          blocks: [15, 16, 17],
        },
        1,
      );

      expect(result.accepted).toBe(false);
      // No debe llegar a Query D
      expect(mockPool.query).toHaveBeenCalledTimes(2);
    });

    it('debe rechazar el latido si pasaron menos de 5 segundos desde el último latido', async () => {
      mockPool.query
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [
            {
              user_id: 1,
              enrollment_id: 10,
              enrollment_status: 'active',
              lesson_status: 'published',
              module_order: 1,
              course_id: 5,
              last_heartbeat_at: new Date(Date.now() - 2_000),
            },
          ],
        })
        .mockResolvedValueOnce({ rowCount: 0, rows: [] });

      const result = await service.handleHeartbeat(
        { progressId: 1, currentPositionSeconds: 15, blockIndex: 1 },
        1,
      );

      expect(result.accepted).toBe(false);
      expect(mockPool.query).toHaveBeenCalledTimes(2);
    });

    it('debe impedir completar la lección si no alcanzó el porcentaje requerido del video', async () => {
      mockPool.query
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [
            {
              enrollment_id: 10,
              enrollment_status: 'active',
              lesson_id: 5,
              lesson_status: 'published',
              module_id: 2,
              module_order: 1,
              course_id: 3,
            },
          ],
        })
        .mockResolvedValueOnce({ rowCount: 0, rows: [] }) // prevModules
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [{ video_id: 9, total_blocks: 10, min_watch_percentage: 85 }],
        });

      mockDb.limit.mockResolvedValueOnce([
        {
          id: 77,
          enrollmentId: 10,
          lessonId: 5,
          watchedBlocks: [0, 1, 2, 3], // 40% < 85%
          isCompleted: false,
        },
      ]);

      await expect(service.completeLesson(1, 5)).rejects.toThrow(BadRequestException);
    });

    it('debe permitir completar la lección cuando alcanzó el porcentaje requerido', async () => {
      mockPool.query
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [
            {
              enrollment_id: 10,
              enrollment_status: 'active',
              lesson_id: 5,
              lesson_status: 'published',
              module_id: 2,
              module_order: 1,
              course_id: 3,
            },
          ],
        })
        .mockResolvedValueOnce({ rowCount: 0, rows: [] }) // prevModules
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [{ video_id: 9, total_blocks: 10, min_watch_percentage: 85 }],
        })
        .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // UPDATE lesson_progress
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ course_completed: false }] }); // Query F

      mockDb.limit.mockResolvedValueOnce([
        {
          id: 77,
          enrollmentId: 10,
          lessonId: 5,
          watchedBlocks: [0, 1, 2, 3, 4, 5, 6, 7, 8], // 90% >= 85%
          isCompleted: false,
        },
      ]);

      const res = await service.completeLesson(1, 5);
      expect(res.success).toBe(true);
      expect(res.isCompleted).toBe(true);
    });

    it('debe permitir completar una lección sin video asignado', async () => {
      mockPool.query
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [
            {
              enrollment_id: 10,
              enrollment_status: 'active',
              lesson_id: 8,
              lesson_status: 'published',
              module_id: 2,
              module_order: 1,
              course_id: 3,
            },
          ],
        })
        .mockResolvedValueOnce({ rowCount: 0, rows: [] }) // prevModules
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [{ video_id: null, total_blocks: 0, min_watch_percentage: 85 }],
        })
        .mockResolvedValueOnce({ rowCount: 1, rows: [] }) // UPDATE lesson_progress
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ course_completed: true }] }) // Query F
        .mockResolvedValueOnce({ rowCount: 1, rows: [] }); // UPDATE enrollments

      mockDb.limit.mockResolvedValueOnce([
        {
          id: 88,
          enrollmentId: 10,
          lessonId: 8,
          watchedBlocks: [],
          isCompleted: false,
        },
      ]);

      const res = await service.completeLesson(1, 8);
      expect(res.success).toBe(true);
      expect(res.courseCompleted).toBe(true);
    });
  });
});
