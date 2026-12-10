import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { PG_POOL } from '../database/database.provider';

describe('NotificationsService', () => {
  let service: NotificationsService;
  let mockPool: { query: jest.Mock };

  beforeEach(async () => {
    mockPool = {
      query: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationsService,
        { provide: PG_POOL, useValue: mockPool },
      ],
    }).compile();

    service = module.get<NotificationsService>(NotificationsService);
  });

  it('debe obtener las notificaciones ordenadas por más recientes primero y el contador de no leídas', async () => {
    const fakeRows = [
      { id: 10, userId: 5, type: 'certificate_issued', title: 'Certificado emitido', isRead: false },
      { id: 9, userId: 5, type: 'grade_published', title: 'Nueva calificación', isRead: true },
    ];
    mockPool.query
      .mockResolvedValueOnce({ rows: fakeRows })
      .mockResolvedValueOnce({ rows: [{ total: 1 }] });

    const res = await service.getUserNotifications(5, 30);

    expect(res.notifications).toEqual(fakeRows);
    expect(res.unreadCount).toBe(1);
    expect(mockPool.query.mock.calls[0][0]).toContain('ORDER BY created_at DESC, id DESC');
    expect(mockPool.query.mock.calls[0][1]).toEqual([5, 30]);
  });

  it('debe lanzar NotFoundException al intentar marcar una notificación que no pertenece al usuario', async () => {
    mockPool.query.mockResolvedValueOnce({ rowCount: 0, rows: [] });

    await expect(service.markAsRead(99, 5)).rejects.toThrow(NotFoundException);
    expect(mockPool.query.mock.calls[0][0]).toContain('WHERE id = $1 AND user_id = $2');
  });

  it('debe marcar una notificación del usuario como leída y actualizar el contador', async () => {
    mockPool.query
      .mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ id: 10, userId: 5, isRead: true }],
      })
      .mockResolvedValueOnce({ rows: [{ total: 2 }] });

    const res = await service.markAsRead(10, 5);

    expect(res.notification.isRead).toBe(true);
    expect(res.unreadCount).toBe(2);
  });

  it('debe marcar todas las notificaciones del usuario como leídas', async () => {
    mockPool.query.mockResolvedValueOnce({ rowCount: 4 });

    const res = await service.markAllAsRead(5);

    expect(res.updatedCount).toBe(4);
    expect(res.unreadCount).toBe(0);
    expect(mockPool.query.mock.calls[0][0]).toContain('WHERE user_id = $1 AND is_read = false');
  });

  it('debe deduplicar destinatarios al emitir notificaciones masivas', async () => {
    mockPool.query.mockResolvedValueOnce({ rowCount: 2 });

    await service.createNotificationsForUsers([5, 8, 5, -1], {
      type: 'forum_reply',
      title: 'Nueva respuesta en el foro',
      message: 'Hay una respuesta nueva.',
    });

    expect(mockPool.query).toHaveBeenCalledTimes(1);
    expect(mockPool.query.mock.calls[0][1][0]).toEqual([5, 8]);
  });
});
