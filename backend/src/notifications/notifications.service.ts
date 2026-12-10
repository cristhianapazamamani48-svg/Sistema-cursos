import { Injectable, Inject, NotFoundException, Logger } from '@nestjs/common';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.provider';
import { NotificationType } from '../database/schema/notifications.schema';

export interface CreateNotificationInput {
  userId: number;
  type: NotificationType | string;
  title: string;
  message: string;
  link?: string | null;
  metadata?: Record<string, any> | null;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  /**
   * Inserta una notificación para un usuario sin interrumpir el flujo principal si ocurre algún error.
   */
  async createNotification(input: CreateNotificationInput): Promise<void> {
    const userId = Number(input.userId);
    if (!Number.isFinite(userId) || userId <= 0) return;

    try {
      await this.pool.query(
        `INSERT INTO notifications (user_id, type, title, message, link, metadata)
         VALUES ($1, $2, $3, $4, $5, $6);`,
        [
          userId,
          input.type,
          input.title,
          input.message,
          input.link ?? null,
          input.metadata ? JSON.stringify(input.metadata) : null,
        ],
      );
    } catch (err) {
      this.logger.warn(
        `No se pudo crear la notificación (${input.type}) para usuario #${userId}: ${(err as Error)?.message}`,
      );
    }
  }

  /**
   * Inserta múltiples notificaciones deduplicadas por userId en una sola operación.
   */
  async createNotificationsForUsers(
    userIds: number[],
    payload: Omit<CreateNotificationInput, 'userId'>,
  ): Promise<void> {
    const uniqueIds = Array.from(
      new Set(userIds.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0)),
    );
    if (uniqueIds.length === 0) return;

    try {
      await this.pool.query(
        `INSERT INTO notifications (user_id, type, title, message, link, metadata)
         SELECT uid, $2, $3, $4, $5, $6::jsonb
         FROM UNNEST($1::bigint[]) AS uid;`,
        [
          uniqueIds,
          payload.type,
          payload.title,
          payload.message,
          payload.link ?? null,
          payload.metadata ? JSON.stringify(payload.metadata) : null,
        ],
      );
    } catch (err) {
      this.logger.warn(
        `No se pudieron crear notificaciones masivas (${payload.type}): ${(err as Error)?.message}`,
      );
    }
  }

  /**
   * Lista las notificaciones del usuario autenticado (más recientes primero) y el contador de no leídas.
   */
  async getUserNotifications(userId: number, limit = 30) {
    const safeLimit = Math.min(Math.max(Number(limit) || 30, 1), 100);

    const [listRes, countRes] = await Promise.all([
      this.pool.query(
        `SELECT id, user_id as "userId", type, title, message, link, metadata,
                is_read as "isRead", read_at as "readAt", created_at as "createdAt"
         FROM notifications
         WHERE user_id = $1
         ORDER BY created_at DESC, id DESC
         LIMIT $2;`,
        [userId, safeLimit],
      ),
      this.pool.query(
        `SELECT COUNT(*)::int as total
         FROM notifications
         WHERE user_id = $1 AND is_read = false;`,
        [userId],
      ),
    ]);

    return {
      notifications: listRes.rows,
      unreadCount: Number(countRes.rows[0]?.total) || 0,
    };
  }

  /**
   * Marca como leída una notificación perteneciente al usuario autenticado.
   */
  async markAsRead(notificationId: number, userId: number) {
    const res = await this.pool.query(
      `UPDATE notifications
          SET is_read = true,
              read_at = COALESCE(read_at, now())
        WHERE id = $1 AND user_id = $2
        RETURNING id, user_id as "userId", type, title, message, link, metadata,
                  is_read as "isRead", read_at as "readAt", created_at as "createdAt";`,
      [notificationId, userId],
    );

    if (res.rowCount === 0) {
      throw new NotFoundException(`Notificación #${notificationId} no encontrada`);
    }

    const countRes = await this.pool.query(
      `SELECT COUNT(*)::int as total
       FROM notifications
       WHERE user_id = $1 AND is_read = false;`,
      [userId],
    );

    return {
      notification: res.rows[0],
      unreadCount: Number(countRes.rows[0]?.total) || 0,
    };
  }

  /**
   * Marca todas las notificaciones del usuario autenticado como leídas.
   */
  async markAllAsRead(userId: number) {
    const res = await this.pool.query(
      `UPDATE notifications
          SET is_read = true,
              read_at = now()
        WHERE user_id = $1 AND is_read = false;`,
      [userId],
    );

    return {
      updatedCount: res.rowCount || 0,
      unreadCount: 0,
    };
  }
}
