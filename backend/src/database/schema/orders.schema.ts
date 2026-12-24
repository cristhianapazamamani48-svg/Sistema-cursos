import { pgTable, bigint, text, integer, numeric, boolean, timestamp, jsonb } from 'drizzle-orm/pg-core';
import { users } from './users.schema';
import { courses } from './courses.schema';

export const orderStatusValues = ['pending', 'paid', 'failed', 'refunded', 'expired'] as const;
export type OrderStatus = (typeof orderStatusValues)[number];

export const transactionProviderValues = [
  'qr_simple',
  'tigo_money',
  'yolo',
  'card',
  'bank_transfer',
  'other',
] as const;
export type TransactionProvider = (typeof transactionProviderValues)[number];

export const transactionStatusValues = ['pending', 'completed', 'failed'] as const;
export type TransactionStatus = (typeof transactionStatusValues)[number];

export const orders = pgTable('orders', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  userId: bigint('user_id', { mode: 'number' })
    .notNull()
    .references(() => users.id),
  courseId: bigint('course_id', { mode: 'number' })
    .notNull()
    .references(() => courses.id),
  amount: numeric('amount', { precision: 10, scale: 2 }).notNull(),
  currency: text('currency', { enum: ['BOB', 'USD'] }).notNull(),
  status: text('status', { enum: orderStatusValues }).notNull().default('pending'),
  confirmedBy: bigint('confirmed_by', { mode: 'number' }).references(() => users.id),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
  receiptUrl: text('receipt_url'),
  billingNit: text('billing_nit'),
  billingName: text('billing_name'),
  saleNumber: bigint('sale_number', { mode: 'number' }).unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const paymentSettings = pgTable('payment_settings', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  bankName: text('bank_name').notNull().default('Banco Nacional de Bolivia (BNB)'),
  accountNumber: text('account_number').notNull().default('1000-234567-89'),
  accountHolder: text('account_holder').notNull().default('EducaSuite 360 S.R.L.'),
  accountType: text('account_type').notNull().default('Caja de Ahorros (BOB)'),
  qrImageUrl: text('qr_image_url'),
  paymentDeadlineHours: integer('payment_deadline_hours').notNull().default(48),
  instructions: text('instructions').notNull(),
  updatedBy: bigint('updated_by', { mode: 'number' }).references(() => users.id),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const transactions = pgTable('transactions', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  orderId: bigint('order_id', { mode: 'number' })
    .notNull()
    .references(() => orders.id),
  provider: text('provider', { enum: transactionProviderValues }).notNull(),
  providerReference: text('provider_reference'),
  status: text('status', { enum: transactionStatusValues }).notNull().default('pending'),
  rawResponse: jsonb('raw_response'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const refunds = pgTable('refunds', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  orderId: bigint('order_id', { mode: 'number' })
    .notNull()
    .unique()
    .references(() => orders.id, { onDelete: 'cascade' }),
  userId: bigint('user_id', { mode: 'number' })
    .notNull()
    .references(() => users.id),
  courseId: bigint('course_id', { mode: 'number' })
    .notNull()
    .references(() => courses.id),
  amount: numeric('amount', { precision: 10, scale: 2 }).notNull(),
  currency: text('currency', { enum: ['BOB', 'USD'] }).notNull().default('BOB'),
  reason: text('reason').notNull(),
  refundedBy: bigint('refunded_by', { mode: 'number' })
    .notNull()
    .references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const invoices = pgTable('invoices', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  orderId: bigint('order_id', { mode: 'number' })
    .notNull()
    .unique()
    .references(() => orders.id, { onDelete: 'cascade' }),
  invoiceNumber: text('invoice_number').notNull(),
  issuedAt: timestamp('issued_at', { withTimezone: true }).notNull().defaultNow(),
  status: text('status', { enum: ['emitida', 'anulada'] }).notNull().default('emitida'),
  fileUrl: text('file_url').notNull(),
  needsReview: boolean('needs_review').notNull().default(false),
  voidedBy: bigint('voided_by', { mode: 'number' }).references(() => users.id),
  voidReason: text('void_reason'),
  voidedAt: timestamp('voided_at', { withTimezone: true }),
  createdBy: bigint('created_by', { mode: 'number' }).references(() => users.id),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type Order = typeof orders.$inferSelect;
export type NewOrder = typeof orders.$inferInsert;
export type Transaction = typeof transactions.$inferSelect;
export type NewTransaction = typeof transactions.$inferInsert;
export type PaymentSetting = typeof paymentSettings.$inferSelect;
export type NewPaymentSetting = typeof paymentSettings.$inferInsert;
export type Refund = typeof refunds.$inferSelect;
export type NewRefund = typeof refunds.$inferInsert;
export type Invoice = typeof invoices.$inferSelect;
export type NewInvoice = typeof invoices.$inferInsert;
