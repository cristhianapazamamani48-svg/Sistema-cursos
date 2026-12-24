import {
  Injectable,
  Inject,
  Optional,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { Pool } from 'pg';
import { PG_POOL, DRIZZLE_DB, DrizzleDb } from '../database/database.provider';
import { orders, enrollments, courses } from '../database/schema';
import { eq, and } from 'drizzle-orm';
import {
  CreateOrderDto,
  SubmitOrderReceiptDto,
  UpdatePaymentSettingsDto,
  ConfirmManualPaymentDto,
  WebhookPaymentDto,
  AdminEnrollDto,
  RejectOrderDto,
  RefundOrderDto,
  RegisterInvoiceDto,
  VoidInvoiceDto,
} from './dto/order.dto';
import { NotificationsService } from '../notifications/notifications.service';
import { EmailService } from '../email/email.service';

@Injectable()
export class OrdersService {
  constructor(
    @Inject(PG_POOL) private readonly pool: Pool,
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDb,
    @Optional() private readonly notificationsService?: NotificationsService,
    @Optional() private readonly emailService?: EmailService,
  ) {}

  /**
   * 1. Crear una orden de compra
   */
  async createOrder(userId: number, dto: CreateOrderDto) {
    const [course] = await this.db
      .select()
      .from(courses)
      .where(eq(courses.id, dto.courseId))
      .limit(1);

    if (!course) {
      throw new NotFoundException(`Curso #${dto.courseId} no encontrado`);
    }

    if (course.status !== 'published') {
      throw new BadRequestException('El curso no está disponible para compra');
    }

    const [existingEnrollment] = await this.db
      .select()
      .from(enrollments)
      .where(and(eq(enrollments.userId, userId), eq(enrollments.courseId, dto.courseId)))
      .limit(1);

    if (existingEnrollment && existingEnrollment.status !== 'cancelled') {
      throw new ConflictException('Ya tienes acceso a este curso');
    }

    const [existingOrder] = await this.db
      .select()
      .from(orders)
      .where(
        and(
          eq(orders.userId, userId),
          eq(orders.courseId, dto.courseId),
          eq(orders.status, 'pending'),
        ),
      )
      .limit(1);

    const cleanBillingNit = dto.billingNit?.trim() || null;
    const cleanBillingName = dto.billingName?.trim() || null;
    const cleanReceiptUrl = dto.receiptUrl?.trim() || null;

    if (existingOrder) {
      let currentOrder: any = existingOrder;
      if (cleanReceiptUrl || cleanBillingNit !== null || cleanBillingName !== null) {
        const updRes = await this.pool.query(
          `UPDATE orders
              SET billing_nit  = COALESCE($1, billing_nit),
                  billing_name = COALESCE($2, billing_name),
                  receipt_url  = COALESCE($3, receipt_url),
                  updated_at   = now()
            WHERE id = $4
            RETURNING id, user_id as "userId", course_id as "courseId", amount, currency, status,
                      receipt_url as "receiptUrl", billing_nit as "billingNit", billing_name as "billingName",
                      created_at as "createdAt";`,
          [cleanBillingNit, cleanBillingName, cleanReceiptUrl, existingOrder.id],
        );
        if (updRes.rows[0]) {
          currentOrder = updRes.rows[0];
        }
        if (cleanReceiptUrl) {
          await this.notifyAdminsReceiptUploaded(
            Number(existingOrder.id),
            userId,
            course.title,
            existingOrder.amount,
            existingOrder.currency,
          );
        }
      }

      return {
        message: cleanReceiptUrl
          ? 'Comprobante enviado correctamente. Un administrador validará tu pago.'
          : 'Ya tienes una orden de pago pendiente para este curso',
        id: Number(currentOrder.id),
        amount: currentOrder.amount,
        currency: currentOrder.currency,
        status: currentOrder.status,
        order: currentOrder,
      };
    }

    const priceNum = Number(course.price);
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');

      const orderInsertRes = await client.query(
        `INSERT INTO orders (user_id, course_id, amount, currency, status, billing_nit, billing_name, receipt_url, sale_number)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CASE WHEN $9::boolean THEN nextval('orders_sale_number_seq') ELSE NULL END)
         RETURNING id, user_id, course_id, amount, currency, status, billing_nit as "billingNit", billing_name as "billingName", receipt_url as "receiptUrl", sale_number as "saleNumber";`,
        [
          userId,
          dto.courseId,
          course.price,
          course.currency,
          priceNum === 0 ? 'paid' : 'pending',
          cleanBillingNit,
          cleanBillingName,
          cleanReceiptUrl,
          priceNum === 0,
        ],
      );
      const newOrder = orderInsertRes.rows[0];

      if (priceNum === 0) {
        await this.executeEnrollmentUpsert(client, userId, dto.courseId, newOrder.id, null);
      }

      await client.query('COMMIT');

      if (priceNum > 0 && cleanReceiptUrl) {
        await this.notifyAdminsReceiptUploaded(
          Number(newOrder.id),
          userId,
          course.title,
          newOrder.amount,
          newOrder.currency,
        );
      }

      return {
        message: priceNum === 0 ? 'Curso gratuito activado con éxito' : 'Orden de compra creada',
        id: Number(newOrder.id),
        amount: newOrder.amount,
        currency: newOrder.currency,
        status: newOrder.status,
        order: newOrder,
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * 2. Confirmación de pago manual por un Admin
   * Solo se puede confirmar órdenes en estado 'pending'.
   */
  async confirmManualPayment(orderId: number, adminId: number, dto: ConfirmManualPaymentDto) {
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');

      const orderRes = await client.query(
        `SELECT o.id, o.user_id, o.course_id, o.amount, o.currency, o.status,
                c.title as course_title, u.email as user_email, u.full_name as user_full_name
           FROM orders o
           LEFT JOIN courses c ON c.id = o.course_id
           LEFT JOIN users u ON u.id = o.user_id
          WHERE o.id = $1
          FOR UPDATE OF o;`,
        [orderId],
      );

      if (orderRes.rowCount === 0) {
        throw new NotFoundException(`Orden #${orderId} no encontrada`);
      }

      const order = orderRes.rows[0];

      if (order.status !== 'pending') {
        throw new BadRequestException(
          `Solo se pueden aprobar órdenes pendientes. Esta orden está en estado '${order.status}'`,
        );
      }

      const now = new Date();

      const updateOrderRes = await client.query(
        `UPDATE orders
            SET status       = 'paid',
                confirmed_by = $1,
                confirmed_at = $2,
                receipt_url  = COALESCE($3, receipt_url),
                sale_number  = COALESCE(sale_number, nextval('orders_sale_number_seq')),
                updated_at   = $2
          WHERE id = $4
          RETURNING sale_number;`,
        [adminId, now, dto.receiptUrl?.trim() || null, orderId],
      );
      const rawSaleNumber = updateOrderRes?.rows?.[0]?.sale_number;
      const saleNumber = rawSaleNumber != null ? Number(rawSaleNumber) : null;

      const enrollmentId = await this.executeEnrollmentUpsert(
        client,
        order.user_id,
        order.course_id,
        orderId,
        null,
      );

      await client.query(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata, created_at)
         VALUES ($1, $2, $3, $4, $5, $6);`,
        [
          adminId,
          'order.manual_paid',
          'orders',
          orderId,
          JSON.stringify({ enrollmentId, saleNumber, notes: dto.notes, receiptUrl: dto.receiptUrl }),
          now,
        ],
      );

      await client.query('COMMIT');

      const courseTitle = order.course_title || `Curso #${order.course_id}`;
      const saleLabel = saleNumber ? ` (Recibo interno VTA-${String(saleNumber).padStart(6, '0')})` : '';
      await this.notificationsService?.createNotification({
        userId: Number(order.user_id),
        type: 'payment_approved',
        title: 'Pago aprobado',
        message: `Tu pago por "${courseTitle}" fue aprobado${saleLabel} y tu inscripción ya está activa.`,
        link: 'my-courses',
        metadata: { orderId, enrollmentId, saleNumber, courseId: Number(order.course_id) },
      });

      if (order.user_email) {
        await this.emailService
          ?.sendPaymentConfirmedEmail({
            to: order.user_email,
            fullName: order.user_full_name || order.user_email.split('@')[0],
            courseTitle,
            amount: order.amount ?? 0,
            currency: order.currency || 'BOB',
            saleNumber,
          })
          .catch(() => {});
      }

      return {
        message: 'Pago confirmado e inscripción activada exitosamente',
        orderId,
        enrollmentId,
        saleNumber,
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * 3. Rechazar una orden pendiente (marca como 'failed')
   */
  async rejectOrder(orderId: number, adminId: number, dto: RejectOrderDto) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const orderRes = await client.query(
        `SELECT o.id, o.user_id, o.course_id, o.status,
                c.title as course_title, u.email as user_email, u.full_name as user_full_name
           FROM orders o
           LEFT JOIN courses c ON c.id = o.course_id
           LEFT JOIN users u ON u.id = o.user_id
          WHERE o.id = $1
          FOR UPDATE OF o;`,
        [orderId],
      );

      if (orderRes.rowCount === 0) {
        throw new NotFoundException(`Orden #${orderId} no encontrada`);
      }

      const order = orderRes.rows[0];

      if (order.status !== 'pending') {
        throw new BadRequestException(
          `Solo se pueden rechazar órdenes pendientes. Esta orden está en estado '${order.status}'`,
        );
      }

      await client.query(
        `UPDATE orders
            SET status       = 'failed',
                confirmed_by = $1,
                confirmed_at = now(),
                updated_at   = now()
          WHERE id = $2;`,
        [adminId, orderId],
      );

      await client.query(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata, created_at)
         VALUES ($1, $2, $3, $4, $5, now());`,
        [adminId, 'order.rejected', 'orders', orderId, JSON.stringify({ reason: dto.reason })],
      );

      await client.query('COMMIT');

      const courseTitle = order.course_title || `Curso #${order.course_id}`;
      const reasonSuffix = dto.reason?.trim() ? ` Motivo: ${dto.reason.trim()}` : '';
      await this.notificationsService?.createNotification({
        userId: Number(order.user_id),
        type: 'payment_rejected',
        title: 'Pago rechazado',
        message: `Tu pago por "${courseTitle}" fue rechazado.${reasonSuffix}`,
        link: 'my-orders',
        metadata: { orderId, courseId: Number(order.course_id), reason: dto.reason || null },
      });

      if (order.user_email) {
        await this.emailService
          ?.sendPaymentRejectedEmail({
            to: order.user_email,
            fullName: order.user_full_name || order.user_email.split('@')[0],
            courseTitle,
            reason: dto.reason || null,
          })
          .catch(() => {});
      }

      return { message: 'Orden rechazada correctamente', orderId };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * 3b. Reembolsar una orden pagada con motivo obligatorio (marca como 'refunded', retira acceso, registra en bitácora y notifica)
   */
  async refundOrder(orderId: number, adminId: number, dto: RefundOrderDto) {
    const cleanReason = dto.reason?.trim();
    if (!cleanReason || cleanReason.length < 5) {
      throw new BadRequestException('El motivo del reembolso es obligatorio (mínimo 5 caracteres)');
    }

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');

      const orderRes = await client.query(
        `SELECT o.id, o.user_id, o.course_id, o.amount, o.currency, o.status, o.sale_number,
                c.title as course_title, u.email as user_email, u.full_name as user_full_name
           FROM orders o
           LEFT JOIN courses c ON c.id = o.course_id
           LEFT JOIN users u ON u.id = o.user_id
          WHERE o.id = $1
          FOR UPDATE OF o;`,
        [orderId],
      );

      if (orderRes.rowCount === 0) {
        throw new NotFoundException(`Orden #${orderId} no encontrada`);
      }

      const order = orderRes.rows[0];

      if (order.status === 'refunded') {
        throw new BadRequestException('Esta orden ya fue reembolsada anteriormente');
      }

      if (order.status !== 'paid') {
        throw new BadRequestException(
          `Solo se pueden reembolsar órdenes pagadas. Esta orden está en estado '${order.status}'`,
        );
      }

      const existingRefundRes = await client.query(
        `SELECT id FROM refunds WHERE order_id = $1 LIMIT 1;`,
        [orderId],
      );
      if (existingRefundRes.rowCount && existingRefundRes.rowCount > 0) {
        throw new ConflictException(`Ya existe un reembolso registrado para la orden #${orderId}`);
      }

      const now = new Date();

      const refundInsertRes = await client.query(
        `INSERT INTO refunds (order_id, user_id, course_id, amount, currency, reason, refunded_by, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id, order_id as "orderId", user_id as "userId", course_id as "courseId",
                   amount, currency, reason, refunded_by as "refundedBy", created_at as "createdAt";`,
        [
          orderId,
          order.user_id,
          order.course_id,
          order.amount,
          order.currency || 'BOB',
          cleanReason,
          adminId,
          now,
        ],
      );
      const refund = refundInsertRes.rows[0];

      await client.query(
        `UPDATE orders
            SET status     = 'refunded',
                updated_at = $1
          WHERE id = $2;`,
        [now, orderId],
      );

      const enrollCancelRes = await client.query(
        `UPDATE enrollments
            SET status     = 'cancelled',
                updated_at = $1
          WHERE user_id = $2
            AND course_id = $3
            AND status <> 'cancelled'
          RETURNING id;`,
        [now, order.user_id, order.course_id],
      );
      const cancelledEnrollmentId = enrollCancelRes.rows?.[0]?.id
        ? Number(enrollCancelRes.rows[0].id)
        : null;

      // Si existe una factura emitida asociada a la orden, marcarla para revisión
      const invoiceReviewRes = await client.query(
        `UPDATE invoices
            SET needs_review = true,
                updated_at   = $1
          WHERE order_id = $2
            AND status = 'emitida'
          RETURNING id, invoice_number;`,
        [now, orderId],
      );
      const invoiceMarkedForReview = (invoiceReviewRes.rowCount ?? 0) > 0;

      await client.query(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata, created_at)
         VALUES ($1, $2, $3, $4, $5, $6);`,
        [
          adminId,
          'order.refunded',
          'orders',
          orderId,
          JSON.stringify({
            refundId: refund.id,
            saleNumber: order.sale_number ? Number(order.sale_number) : null,
            amount: order.amount,
            currency: order.currency || 'BOB',
            reason: cleanReason,
            cancelledEnrollmentId,
            invoiceMarkedForReview,
          }),
          now,
        ],
      );

      await client.query('COMMIT');

      const courseTitle = order.course_title || `Curso #${order.course_id}`;
      await this.notificationsService?.createNotification({
        userId: Number(order.user_id),
        type: 'order_refunded',
        title: 'Reembolso procesado',
        message: `Se procesó el reembolso de tu orden #${orderId} ("${courseTitle}") y se retiró el acceso al curso. Motivo: ${cleanReason}`,
        link: 'my-orders',
        metadata: {
          orderId,
          refundId: Number(refund.id),
          courseId: Number(order.course_id),
          reason: cleanReason,
        },
      });

      if (order.user_email) {
        await this.emailService
          ?.sendRefundEmail({
            to: order.user_email,
            fullName: order.user_full_name || order.user_email.split('@')[0],
            courseTitle,
            orderId,
            amount: order.amount,
            currency: order.currency || 'BOB',
            reason: cleanReason,
          })
          .catch(() => {});
      }

      return {
        message: 'Reembolso registrado, acceso retirado y estudiante notificado correctamente',
        orderId,
        refund,
        cancelledEnrollmentId,
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * 3c. Registrar factura emitida para una orden pagada (Admin / Superadmin)
   * Notifica al estudiante en la app y por correo electrónico.
   */
  async registerInvoice(orderId: number, adminId: number, dto: RegisterInvoiceDto) {
    const orderRes = await this.pool.query(
      `SELECT o.id, o.user_id, o.course_id, o.amount, o.currency, o.status,
              c.title as course_title, u.email as user_email, u.full_name as user_full_name
         FROM orders o
         LEFT JOIN courses c ON c.id = o.course_id
         LEFT JOIN users u ON u.id = o.user_id
        WHERE o.id = $1
        LIMIT 1;`,
      [orderId],
    );

    if (orderRes.rowCount === 0) {
      throw new NotFoundException(`Orden #${orderId} no encontrada`);
    }

    const order = orderRes.rows[0];
    if (order.status !== 'paid') {
      throw new BadRequestException(
        `Solo se pueden registrar facturas para órdenes pagadas (estado actual: '${order.status}')`,
      );
    }

    const existingRes = await this.pool.query(
      `SELECT id, status FROM invoices WHERE order_id = $1 LIMIT 1;`,
      [orderId],
    );

    if (existingRes.rowCount && existingRes.rowCount > 0 && existingRes.rows[0].status === 'emitida') {
      throw new ConflictException(`La orden #${orderId} ya tiene una factura emitida registrada`);
    }

    const issuedAtDate = dto.issuedAt ? new Date(dto.issuedAt) : new Date();
    const invoiceNumber = dto.invoiceNumber.trim();
    const fileUrl = dto.fileUrl.trim();

    let invoice;
    if (existingRes.rowCount && existingRes.rowCount > 0) {
      const updRes = await this.pool.query(
        `UPDATE invoices
            SET invoice_number = $1,
                issued_at      = $2,
                status         = 'emitida',
                file_url       = $3,
                needs_review   = false,
                voided_by      = NULL,
                void_reason    = NULL,
                voided_at      = NULL,
                created_by     = $4,
                updated_at     = now()
          WHERE order_id = $5
          RETURNING id, order_id as "orderId", invoice_number as "invoiceNumber",
                    issued_at as "issuedAt", status, file_url as "fileUrl",
                    needs_review as "needsReview", created_at as "createdAt";`,
        [invoiceNumber, issuedAtDate, fileUrl, adminId, orderId],
      );
      invoice = updRes.rows[0];
    } else {
      const insRes = await this.pool.query(
        `INSERT INTO invoices (order_id, invoice_number, issued_at, status, file_url, created_by)
         VALUES ($1, $2, $3, 'emitida', $4, $5)
         RETURNING id, order_id as "orderId", invoice_number as "invoiceNumber",
                   issued_at as "issuedAt", status, file_url as "fileUrl",
                   needs_review as "needsReview", created_at as "createdAt";`,
        [orderId, invoiceNumber, issuedAtDate, fileUrl, adminId],
      );
      invoice = insRes.rows[0];
    }

    await this.pool
      .query(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata, created_at)
         VALUES ($1, $2, $3, $4, $5, now());`,
        [
          adminId,
          'invoice.issued',
          'invoices',
          invoice.id,
          JSON.stringify({ orderId, invoiceNumber, issuedAt: issuedAtDate.toISOString() }),
        ],
      )
      .catch(() => {});

    const courseTitle = order.course_title || `Curso #${order.course_id}`;
    await this.notificationsService?.createNotification({
      userId: Number(order.user_id),
      type: 'invoice_issued',
      title: 'Factura emitida',
      message: `Tu factura N° ${invoiceNumber} por "${courseTitle}" ya está disponible en Mis pagos.`,
      link: 'my-orders',
      metadata: { orderId, invoiceId: Number(invoice.id), invoiceNumber },
    });

    if (order.user_email) {
      const formattedDate = issuedAtDate.toLocaleDateString('es-BO', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      });
      await this.emailService
        ?.sendInvoiceIssuedEmail({
          to: order.user_email,
          fullName: order.user_full_name || order.user_email.split('@')[0],
          courseTitle,
          invoiceNumber,
          amount: order.amount,
          currency: order.currency || 'BOB',
          issuedAt: formattedDate,
          invoiceUrl: /^https?:\/\//i.test(fileUrl) ? fileUrl : null,
        })
        .catch(() => {});
    }

    return {
      message: `Factura N° ${invoiceNumber} registrada y notificada correctamente`,
      invoice,
    };
  }

  /**
   * 3d. Anular factura emitida con motivo obligatorio y registro en bitácora (Admin / Superadmin)
   */
  async voidInvoice(orderId: number, adminId: number, dto: VoidInvoiceDto) {
    const cleanReason = dto.reason?.trim();
    if (!cleanReason || cleanReason.length < 5) {
      throw new BadRequestException('El motivo de anulación es obligatorio (mínimo 5 caracteres)');
    }

    const existingRes = await this.pool.query(
      `SELECT id, invoice_number, status FROM invoices WHERE order_id = $1 LIMIT 1;`,
      [orderId],
    );

    if (existingRes.rowCount === 0) {
      throw new NotFoundException(`No existe una factura registrada para la orden #${orderId}`);
    }

    const existing = existingRes.rows[0];
    if (existing.status === 'anulada') {
      throw new BadRequestException('Esta factura ya fue anulada previamente');
    }

    const updRes = await this.pool.query(
      `UPDATE invoices
          SET status       = 'anulada',
              needs_review = false,
              voided_by    = $1,
              void_reason  = $2,
              voided_at    = now(),
              updated_at   = now()
        WHERE id = $3
        RETURNING id, order_id as "orderId", invoice_number as "invoiceNumber",
                  issued_at as "issuedAt", status, file_url as "fileUrl",
                  needs_review as "needsReview", voided_by as "voidedBy",
                  void_reason as "voidReason", voided_at as "voidedAt";`,
      [adminId, cleanReason, existing.id],
    );
    const voided = updRes.rows[0];

    await this.pool
      .query(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata, created_at)
         VALUES ($1, $2, $3, $4, $5, now());`,
        [
          adminId,
          'invoice.voided',
          'invoices',
          existing.id,
          JSON.stringify({
            orderId,
            invoiceNumber: existing.invoice_number,
            reason: cleanReason,
          }),
        ],
      )
      .catch(() => {});

    return {
      message: `Factura N° ${existing.invoice_number} anulada correctamente`,
      invoice: voided,
    };
  }

  /**
   * 4. Webhook de Pasarela de Pagos (Idempotente)
   */
  async handlePaymentWebhook(dto: WebhookPaymentDto) {
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');

      let txId: number | null = null;
      try {
        const txRes = await client.query(
          `INSERT INTO transactions (order_id, provider, provider_reference, status, raw_response)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (provider, provider_reference) WHERE provider_reference IS NOT NULL DO NOTHING
           RETURNING id;`,
          [
            dto.orderId,
            dto.provider,
            dto.providerReference,
            dto.status,
            dto.rawResponse ? JSON.stringify(dto.rawResponse) : null,
          ],
        );
        if (txRes.rowCount === 0) {
          await client.query('ROLLBACK');
          return { status: 'already_processed', message: 'Notificación ya procesada con anterioridad' };
        }
        txId = txRes.rows[0].id;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }

      if (dto.status !== 'completed') {
        await client.query('COMMIT');
        return { status: 'failed', message: 'Transacción registrada como fallida' };
      }

      const orderRes = await client.query(
        `SELECT o.id, o.user_id, o.course_id, o.amount, o.currency, o.status,
                c.title as course_title, u.email as user_email, u.full_name as user_full_name
           FROM orders o
           LEFT JOIN courses c ON c.id = o.course_id
           LEFT JOIN users u ON u.id = o.user_id
          WHERE o.id = $1
          FOR UPDATE OF o;`,
        [dto.orderId],
      );

      if (orderRes.rowCount === 0) {
        throw new NotFoundException(`Orden #${dto.orderId} no existe`);
      }

      const order = orderRes.rows[0];

      await client.query(
        `UPDATE orders
            SET status       = 'paid',
                confirmed_at = COALESCE(confirmed_at, now()),
                sale_number  = COALESCE(sale_number, nextval('orders_sale_number_seq')),
                updated_at   = now()
          WHERE id = $1;`,
        [dto.orderId],
      );

      const enrollmentId = await this.executeEnrollmentUpsert(
        client,
        order.user_id,
        order.course_id,
        dto.orderId,
        null,
      );

      await client.query('COMMIT');

      const courseTitle = order.course_title || `Curso #${order.course_id}`;
      await this.notificationsService?.createNotification({
        userId: Number(order.user_id),
        type: 'payment_approved',
        title: 'Pago aprobado',
        message: `Tu pago por "${courseTitle}" fue confirmado y tu inscripción ya está activa.`,
        link: 'my-courses',
        metadata: { orderId: dto.orderId, enrollmentId, courseId: Number(order.course_id) },
      });

      if (order.user_email) {
        await this.emailService
          ?.sendPaymentConfirmedEmail({
            to: order.user_email,
            fullName: order.user_full_name || order.user_email.split('@')[0],
            courseTitle,
            amount: order.amount ?? 0,
            currency: order.currency || 'BOB',
          })
          .catch(() => {});
      }

      return {
        status: 'success',
        message: 'Pago procesado e inscripción activada',
        transactionId: txId,
        enrollmentId,
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * 5. Inscripción manual por Administrador (becas, convenios, etc.)
   */
  async adminEnrollUser(adminId: number, dto: AdminEnrollDto) {
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');

      const enrollmentId = await this.executeEnrollmentUpsert(
        client,
        dto.userId,
        dto.courseId,
        null,
        adminId,
      );

      await client.query(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata, created_at)
         VALUES ($1, $2, $3, $4, $5, now());`,
        [
          adminId,
          'enrollment.manual_assigned',
          'enrollments',
          enrollmentId,
          JSON.stringify({ userId: dto.userId, courseId: dto.courseId }),
        ],
      );

      await client.query('COMMIT');

      return {
        message: 'Estudiante inscrito manualmente por administrador',
        enrollmentId,
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Consulta E: INSERT o REACTIVACIÓN de inscripción (Upsert atómico).
   */
  private async executeEnrollmentUpsert(
    client: any,
    userId: number,
    courseId: number,
    orderId: number | null,
    enrolledBy: number | null,
  ): Promise<number> {
    const queryE = `
      INSERT INTO enrollments (user_id, course_id, order_id, enrolled_by, status)
      VALUES ($1, $2, $3, $4, 'active')
      ON CONFLICT (user_id, course_id) DO UPDATE
        SET status      = CASE WHEN enrollments.completed_at IS NOT NULL
                               THEN 'completed' ELSE 'active' END,
            order_id    = EXCLUDED.order_id,
            enrolled_by = EXCLUDED.enrolled_by,
            updated_at  = now()
        WHERE enrollments.status = 'cancelled'
      RETURNING id;
    `;

    const res = await client.query(queryE, [userId, courseId, orderId, enrolledBy]);
    if (res.rowCount && res.rowCount > 0) {
      return res.rows[0].id;
    }

    const checkRes = await client.query(
      `SELECT id FROM enrollments WHERE user_id = $1 AND course_id = $2;`,
      [userId, courseId],
    );
    return checkRes.rows[0]?.id;
  }

  /**
   * Notifica a todos los administradores activos cuando un estudiante envía un comprobante.
   */
  private async notifyAdminsReceiptUploaded(
    orderId: number,
    studentId: number,
    courseTitle: string,
    amount: string | number,
    currency: string,
  ): Promise<void> {
    if (!this.notificationsService) return;
    try {
      const [adminsRes, studentRes] = await Promise.all([
        this.pool.query(
          `SELECT id FROM users WHERE role IN ('admin', 'superadmin') AND is_active = true;`,
        ),
        this.pool.query(`SELECT full_name, email FROM users WHERE id = $1 LIMIT 1;`, [studentId]),
      ]);
      const adminIds = adminsRes.rows.map((r) => Number(r.id)).filter((id) => id !== Number(studentId));
      if (adminIds.length === 0) return;

      const studentRow = studentRes.rows[0];
      const studentName =
        studentRow?.full_name?.trim() || studentRow?.email?.split('@')[0] || `Usuario #${studentId}`;

      await this.notificationsService.createNotificationsForUsers(adminIds, {
        type: 'payment_receipt_uploaded',
        title: 'Nuevo comprobante de pago',
        message: `${studentName} subió el comprobante de la Orden #${orderId} (${courseTitle} — ${amount} ${currency}).`,
        link: 'admin',
        metadata: {
          orderId,
          adminTab: 'orders',
        },
      });
    } catch {
      // No interrumpir flujo principal si falla la notificación
    }
  }

  /**
   * Subir o actualizar comprobante y datos de facturación de una orden pendiente propia
   */
  async submitOrderReceipt(orderId: number, userId: number, dto: SubmitOrderReceiptDto) {
    const orderRes = await this.pool.query(
      `SELECT o.id, o.user_id, o.course_id, o.amount, o.currency, o.status, c.title as course_title
         FROM orders o
         LEFT JOIN courses c ON c.id = o.course_id
        WHERE o.id = $1
        LIMIT 1;`,
      [orderId],
    );

    if (orderRes.rowCount === 0) {
      throw new NotFoundException(`Orden #${orderId} no encontrada`);
    }

    const order = orderRes.rows[0];
    if (Number(order.user_id) !== Number(userId)) {
      throw new ForbiddenException('No tienes permiso para actualizar esta orden');
    }
    if (order.status !== 'pending') {
      throw new BadRequestException('Solo se puede adjuntar comprobante a órdenes pendientes');
    }

    const cleanNit = dto.billingNit !== undefined ? dto.billingNit.trim() || null : undefined;
    const cleanName = dto.billingName !== undefined ? dto.billingName.trim() || null : undefined;

    const updateRes = await this.pool.query(
      `UPDATE orders
          SET receipt_url  = $1,
              billing_nit  = CASE WHEN $2::boolean THEN $3 ELSE billing_nit END,
              billing_name = CASE WHEN $4::boolean THEN $5 ELSE billing_name END,
              updated_at   = now()
        WHERE id = $6
        RETURNING id, user_id as "userId", course_id as "courseId", amount, currency, status,
                  receipt_url as "receiptUrl", billing_nit as "billingNit", billing_name as "billingName",
                  confirmed_at as "confirmedAt", created_at as "createdAt";`,
      [
        dto.receiptUrl.trim(),
        cleanNit !== undefined,
        cleanNit ?? null,
        cleanName !== undefined,
        cleanName ?? null,
        orderId,
      ],
    );

    const courseTitle = order.course_title || `Curso #${order.course_id}`;
    await this.notifyAdminsReceiptUploaded(
      orderId,
      userId,
      courseTitle,
      order.amount,
      order.currency,
    );

    return {
      message: 'Comprobante enviado correctamente. El equipo administrativo lo revisará pronto.',
      order: updateRes.rows[0],
    };
  }

  /**
   * Obtener configuración e instrucciones de pago (cuentas, QR y plazo)
   */
  async getPaymentSettings() {
    const res = await this.pool.query(
      `SELECT id,
              bank_name as "bankName",
              account_number as "accountNumber",
              account_holder as "accountHolder",
              account_type as "accountType",
              qr_image_url as "qrImageUrl",
              payment_deadline_hours as "paymentDeadlineHours",
              instructions,
              updated_at as "updatedAt"
         FROM payment_settings
        ORDER BY id ASC
        LIMIT 1;`,
    );

    if (res.rowCount && res.rowCount > 0) {
      return res.rows[0];
    }

    return {
      id: 1,
      bankName: 'Banco Nacional de Bolivia (BNB)',
      accountNumber: '1000-234567-89',
      accountHolder: 'EducaSuite 360 S.R.L.',
      accountType: 'Caja de Ahorros (BOB)',
      qrImageUrl: null,
      paymentDeadlineHours: 48,
      instructions:
        'Realiza la transferencia o escanea el código QR por el monto exacto y sube tu comprobante para activar tu inscripción.',
      updatedAt: new Date().toISOString(),
    };
  }

  /**
   * Actualizar configuración e instrucciones de pago (Admin / Superadmin)
   */
  async updatePaymentSettings(adminId: number, dto: UpdatePaymentSettingsDto) {
    const existing = await this.pool.query(`SELECT id FROM payment_settings ORDER BY id ASC LIMIT 1;`);
    const cleanQr = dto.qrImageUrl ? dto.qrImageUrl.trim() : null;

    let saved;
    if (existing.rowCount && existing.rowCount > 0) {
      const targetId = existing.rows[0].id;
      const upd = await this.pool.query(
        `UPDATE payment_settings
            SET bank_name              = $1,
                account_number         = $2,
                account_holder         = $3,
                account_type           = $4,
                qr_image_url           = $5,
                payment_deadline_hours = $6,
                instructions           = $7,
                updated_by             = $8,
                updated_at             = now()
          WHERE id = $9
          RETURNING id,
                    bank_name as "bankName",
                    account_number as "accountNumber",
                    account_holder as "accountHolder",
                    account_type as "accountType",
                    qr_image_url as "qrImageUrl",
                    payment_deadline_hours as "paymentDeadlineHours",
                    instructions,
                    updated_at as "updatedAt";`,
        [
          dto.bankName,
          dto.accountNumber,
          dto.accountHolder,
          dto.accountType,
          cleanQr,
          dto.paymentDeadlineHours,
          dto.instructions,
          adminId,
          targetId,
        ],
      );
      saved = upd.rows[0];
    } else {
      const ins = await this.pool.query(
        `INSERT INTO payment_settings (
           bank_name, account_number, account_holder, account_type,
           qr_image_url, payment_deadline_hours, instructions, updated_by
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id,
                   bank_name as "bankName",
                   account_number as "accountNumber",
                   account_holder as "accountHolder",
                   account_type as "accountType",
                   qr_image_url as "qrImageUrl",
                   payment_deadline_hours as "paymentDeadlineHours",
                   instructions,
                   updated_at as "updatedAt";`,
        [
          dto.bankName,
          dto.accountNumber,
          dto.accountHolder,
          dto.accountType,
          cleanQr,
          dto.paymentDeadlineHours,
          dto.instructions,
          adminId,
        ],
      );
      saved = ins.rows[0];
    }

    await this.pool
      .query(
        `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata, created_at)
         VALUES ($1, $2, $3, $4, $5, now());`,
        [
          adminId,
          'payment_settings.updated',
          'payment_settings',
          saved.id,
          JSON.stringify({ bankName: saved.bankName, paymentDeadlineHours: saved.paymentDeadlineHours }),
        ],
      )
      .catch(() => {});

    return saved;
  }

  /**
   * Obtener recibo interno de venta para una orden pagada/confirmada
   */
  async getOrderReceipt(orderId: number, requester: { id: number; role: string }) {
    const res = await this.pool.query(
      `SELECT
        o.id,
        o.user_id as "userId",
        o.course_id as "courseId",
        o.amount,
        o.currency,
        o.status,
        o.sale_number as "saleNumber",
        o.billing_nit as "billingNit",
        o.billing_name as "billingName",
        COALESCE(o.confirmed_at, o.created_at) as "issuedAt",
        u.full_name as "buyerName",
        u.email as "buyerEmail",
        c.title as "courseTitle",
        c.slug as "courseSlug"
      FROM orders o
      JOIN users u ON u.id = o.user_id
      JOIN courses c ON c.id = o.course_id
      WHERE o.id = $1
      LIMIT 1;`,
      [orderId],
    );

    if (res.rowCount === 0) {
      throw new NotFoundException(`Orden #${orderId} no encontrada`);
    }

    const row = res.rows[0];
    const isAdmin = requester.role === 'admin' || requester.role === 'superadmin';
    if (Number(row.userId) !== Number(requester.id) && !isAdmin) {
      throw new ForbiddenException('No tienes permiso para acceder a este recibo');
    }

    if (row.status !== 'paid') {
      throw new BadRequestException('El recibo interno solo está disponible para pagos confirmados');
    }

    let saleNumber = row.saleNumber != null ? Number(row.saleNumber) : null;
    if (!saleNumber) {
      const seqUpd = await this.pool.query(
        `UPDATE orders
            SET sale_number = COALESCE(sale_number, nextval('orders_sale_number_seq'))
          WHERE id = $1
          RETURNING sale_number;`,
        [orderId],
      );
      saleNumber = seqUpd.rows[0]?.sale_number != null ? Number(seqUpd.rows[0].sale_number) : orderId;
    }

    const settings = await this.getPaymentSettings();
    const formattedSaleNumber = `VTA-${String(saleNumber).padStart(6, '0')}`;

    return {
      orderId: Number(row.id),
      saleNumber,
      formattedSaleNumber,
      companyName: settings.accountHolder || 'EducaSuite 360 S.R.L.',
      platformName: 'EducaSuite 360',
      buyerName: row.buyerName?.trim() || row.buyerEmail?.split('@')[0] || `Estudiante #${row.userId}`,
      buyerEmail: row.buyerEmail,
      billingName: row.billingName || null,
      billingNit: row.billingNit || null,
      courseTitle: row.courseTitle,
      courseSlug: row.courseSlug,
      amount: row.amount,
      currency: row.currency || 'BOB',
      issuedAt: row.issuedAt,
      legalDisclaimer:
        'RECIBO INTERNO — SIN VALOR FISCAL. Este documento constituye únicamente una constancia interna de pago y matriculación en la plataforma, y no reemplaza ni equivale a una factura tributaria.',
    };
  }

  /**
   * Listar órdenes del usuario autenticado con datos del curso
   */
  async findUserOrders(userId: number) {
    const result = await this.pool.query(
      `SELECT
        o.id,
        o.user_id as "userId",
        o.course_id as "courseId",
        o.amount,
        o.currency,
        o.status,
        o.receipt_url as "receiptUrl",
        o.billing_nit as "billingNit",
        o.billing_name as "billingName",
        o.sale_number as "saleNumber",
        o.confirmed_at as "confirmedAt",
        o.created_at as "createdAt",
        r.reason as "refundReason",
        r.created_at as "refundedAt",
        inv.id as "invoiceId",
        inv.invoice_number as "invoiceNumber",
        inv.issued_at as "invoiceIssuedAt",
        inv.status as "invoiceStatus",
        inv.file_url as "invoiceFileUrl",
        inv.needs_review as "invoiceNeedsReview",
        inv.void_reason as "invoiceVoidReason",
        c.title as "courseTitle",
        c.slug as "courseSlug"
      FROM orders o
      LEFT JOIN refunds r ON r.order_id = o.id
      LEFT JOIN invoices inv ON inv.order_id = o.id
      LEFT JOIN courses c ON c.id = o.course_id
      WHERE o.user_id = $1
      ORDER BY o.created_at DESC;`,
      [userId],
    );
    return result.rows;
  }

  /**
   * Libro de ventas para administración con filtros por fecha, curso y estado, más totales
   */
  async getSalesBook(filters: {
    from?: string;
    to?: string;
    courseId?: number;
    status?: string;
  }) {
    const conditions: string[] = [];
    const params: any[] = [];

    const allowedStatuses = ['all', 'paid', 'pending', 'failed', 'refunded', 'expired'];
    const normalizedStatus =
      filters.status && allowedStatuses.includes(filters.status) ? filters.status : 'paid';

    if (normalizedStatus !== 'all') {
      params.push(normalizedStatus);
      conditions.push(`o.status = $${params.length}`);
    }

    if (filters.from && /^\d{4}-\d{2}-\d{2}$/.test(filters.from)) {
      params.push(filters.from);
      conditions.push(`COALESCE(o.confirmed_at, o.created_at) >= ($${params.length}::date)::timestamptz`);
    }

    if (filters.to && /^\d{4}-\d{2}-\d{2}$/.test(filters.to)) {
      params.push(filters.to);
      conditions.push(
        `COALESCE(o.confirmed_at, o.created_at) < (($${params.length}::date + INTERVAL '1 day'))::timestamptz`,
      );
    }

    if (filters.courseId && Number.isFinite(filters.courseId) && filters.courseId > 0) {
      params.push(Number(filters.courseId));
      conditions.push(`o.course_id = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [rowsRes, coursesRes] = await Promise.all([
      this.pool.query(
        `SELECT
           o.id,
           o.sale_number as "saleNumber",
           COALESCE(o.confirmed_at, o.created_at) as "saleDate",
           o.user_id as "userId",
           u.full_name as "studentName",
           u.email as "studentEmail",
           o.billing_nit as "billingNit",
           o.billing_name as "billingName",
           o.course_id as "courseId",
           c.title as "courseTitle",
           o.amount,
           o.currency,
           o.status,
           inv.id as "invoiceId",
           inv.invoice_number as "invoiceNumber",
           inv.issued_at as "invoiceIssuedAt",
           inv.status as "invoiceStatus",
           inv.file_url as "invoiceFileUrl",
           inv.needs_review as "invoiceNeedsReview",
           inv.void_reason as "invoiceVoidReason"
         FROM orders o
         LEFT JOIN users u ON u.id = o.user_id
         LEFT JOIN courses c ON c.id = o.course_id
         LEFT JOIN invoices inv ON inv.order_id = o.id
         ${whereClause}
         ORDER BY COALESCE(o.confirmed_at, o.created_at) DESC, o.id DESC
         LIMIT 1000;`,
        params,
      ),
      this.pool.query(
        `SELECT id, title
           FROM courses
          ORDER BY title ASC;`,
      ),
    ]);

    const items = rowsRes.rows.map((r) => {
      const saleNum = r.saleNumber != null ? Number(r.saleNumber) : null;
      return {
        id: Number(r.id),
        saleNumber: saleNum,
        formattedSaleNumber: saleNum != null ? `VTA-${String(saleNum).padStart(6, '0')}` : '—',
        saleDate: r.saleDate,
        userId: Number(r.userId),
        studentName: r.studentName?.trim() || r.studentEmail?.split('@')[0] || `Usuario #${r.userId}`,
        studentEmail: r.studentEmail || '',
        billingNit: r.billingNit || '',
        billingName: r.billingName || '',
        courseId: Number(r.courseId),
        courseTitle: r.courseTitle || `Curso #${r.courseId}`,
        amount: Number(r.amount) || 0,
        currency: r.currency || 'BOB',
        status: r.status,
        invoice: r.invoiceId
          ? {
              id: Number(r.invoiceId),
              invoiceNumber: r.invoiceNumber,
              issuedAt: r.invoiceIssuedAt,
              status: r.invoiceStatus,
              fileUrl: r.invoiceFileUrl,
              needsReview: Boolean(r.invoiceNeedsReview),
              voidReason: r.invoiceVoidReason || null,
            }
          : null,
      };
    });

    const totalsByCurrency: Record<string, number> = {};
    let paidCount = 0;
    let totalAmountAll = 0;

    for (const item of items) {
      if (item.status === 'paid') {
        paidCount += 1;
        totalsByCurrency[item.currency] = (totalsByCurrency[item.currency] || 0) + item.amount;
        totalAmountAll += item.amount;
      }
    }

    return {
      items,
      totals: {
        totalCount: items.length,
        paidCount,
        totalAmountBob: totalsByCurrency['BOB'] || 0,
        totalAmountUsd: totalsByCurrency['USD'] || 0,
        totalAmountAll,
        totalsByCurrency,
      },
      courses: coursesRes.rows.map((c) => ({
        id: Number(c.id),
        title: c.title,
      })),
    };
  }

  /**
   * Exportación a CSV del libro de ventas (fecha, nº de venta, estudiante, NIT, razón social, curso, monto y estado)
   */
  async getSalesBookCsv(filters: {
    from?: string;
    to?: string;
    courseId?: number;
    status?: string;
  }): Promise<string> {
    const { items } = await this.getSalesBook(filters);

    const statusLabelMap: Record<string, string> = {
      paid: 'Pagado',
      pending: 'Pendiente',
      failed: 'Rechazado',
      refunded: 'Reembolsado',
      expired: 'Expirado',
    };

    const escapeCsv = (value: unknown): string => {
      const str = value == null ? '' : String(value);
      const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
      return `"${safe.replace(/"/g, '""')}"`;
    };

    const headers = [
      'Fecha',
      'N° de Venta',
      'Estudiante',
      'NIT',
      'Razón Social',
      'Curso',
      'Monto',
      'Estado',
    ];

    const lines = [headers.map(escapeCsv).join(',')];

    for (const item of items) {
      const formattedDate = item.saleDate
        ? new Date(item.saleDate).toISOString().slice(0, 10)
        : '';
      const formattedAmount = `${item.amount.toFixed(2)} ${item.currency}`;
      const statusLabel = statusLabelMap[item.status] || item.status;

      lines.push(
        [
          formattedDate,
          item.formattedSaleNumber,
          item.studentName,
          item.billingNit,
          item.billingName,
          item.courseTitle,
          formattedAmount,
          statusLabel,
        ]
          .map(escapeCsv)
          .join(','),
      );
    }

    return lines.join('\r\n');
  }

  /**
   * Listar todas las órdenes para administración, con datos de estudiante y curso
   */
  async findAllOrdersAdmin() {
    const result = await this.pool.query(`
      SELECT
        o.id,
        o.user_id,
        o.course_id,
        o.amount,
        o.currency,
        o.status,
        o.receipt_url,
        o.billing_nit,
        o.billing_name,
        o.sale_number,
        o.confirmed_by,
        o.confirmed_at,
        o.created_at,
        r.reason      AS refund_reason,
        r.created_at  AS refunded_at,
        u.full_name   AS student_name,
        u.email       AS student_email,
        c.title       AS course_title,
        c.slug        AS course_slug
      FROM orders o
      LEFT JOIN refunds r ON r.order_id = o.id
      LEFT JOIN users  u ON u.id = o.user_id
      LEFT JOIN courses c ON c.id = o.course_id
      ORDER BY
        CASE o.status WHEN 'pending' THEN 0 ELSE 1 END,
        o.created_at DESC
      LIMIT 200;
    `);
    return result.rows;
  }
}
