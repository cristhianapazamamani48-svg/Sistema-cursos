import { pgTable, bigint, text, boolean, timestamp, jsonb } from 'drizzle-orm/pg-core';
import { users } from './users.schema';

export const notificationTypeValues = [
  'payment_approved',
  'payment_rejected',
  'grade_published',
  'certificate_issued',
  'video_approved',
  'video_rejected',
  'forum_reply',
] as const;

export type NotificationType = (typeof notificationTypeValues)[number];

export const notifications = pgTable('notifications', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  userId: bigint('user_id', { mode: 'number' })
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  type: text('type').notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  link: text('link'),
  metadata: jsonb('metadata'),
  isRead: boolean('is_read').notNull().default(false),
  readAt: timestamp('read_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export type Notification = typeof notifications.$inferSelect;
export type NewNotification = typeof notifications.$inferInsert;
