import { Test, TestingModule } from '@nestjs/testing';
import { OrdersService } from './orders.service';
import { PG_POOL, DRIZZLE_DB } from '../database/database.provider';
import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { NotificationsService } from '../notifications/notifications.service';
import { EmailService } from '../email/email.service';

describe('OrdersService', () => {
  let service: OrdersService;
  let mockPool: { query: jest.Mock; connect: jest.Mock };
  let mockDb: any;
  let mockClient: any;
  let mockNotifications: { createNotification: jest.Mock; createNotificationsForUsers: jest.Mock };
  let mockEmailService: {
    sendPaymentConfirmedEmail: jest.Mock;
    sendPaymentRejectedEmail: jest.Mock;
    sendRefundEmail: jest.Mock;
    sendInvoiceIssuedEmail: jest.Mock;
  };

  beforeEach(async () => {
    mockClient = {
      query: jest.fn(),
      release: jest.fn(),
    };
    mockPool = {
      query: jest.fn(),
      connect: jest.fn().mockResolvedValue(mockClient),
    };
    mockNotifications = {
      createNotification: jest.fn().mockResolvedValue(undefined),
      createNotificationsForUsers: jest.fn().mockResolvedValue(undefined),
    };
    mockEmailService = {
      sendPaymentConfirmedEmail: jest.fn().mockResolvedValue(undefined),
      sendPaymentRejectedEmail: jest.fn().mockResolvedValue(undefined),
      sendRefundEmail: jest.fn().mockResolvedValue(undefined),
      sendInvoiceIssuedEmail: jest.fn().mockResolvedValue(undefined),
    };
    mockDb = {
      select: jest.fn().mockReturnThis(),
      from: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      limit: jest.fn(),
      insert: jest.fn().mockReturnThis(),
      values: jest.fn().mockReturnThis(),
      returning: jest.fn(),
      transaction: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        { provide: PG_POOL, useValue: mockPool },
        { provide: DRIZZLE_DB, useValue: mockDb },
        { provide: NotificationsService, useValue: mockNotifications },
        { provide: EmailService, useValue: mockEmailService },
      ],
    }).compile();

    service = module.get<OrdersService>(OrdersService);
  });

  describe('createOrder', () => {
    it('debe rechazar la orden si el usuario ya tiene una inscripción activa', async () => {
      // 1. Curso publicado encontrado
      mockDb.limit.mockResolvedValueOnce([
        { id: 10, status: 'published', price: '250.00', currency: 'BOB' },
      ]);
      // 2. Inscripción activa previa
      mockDb.limit.mockResolvedValueOnce([{ id: 1, status: 'active' }]);

      await expect(
        service.createOrder(1, { courseId: 10 }),
      ).rejects.toThrow(ConflictException);
    });

    it('debe crear la orden con el monto y moneda congelados del curso', async () => {
      // 1. Curso publicado encontrado
      mockDb.limit.mockResolvedValueOnce([
        {
          id: 10,
          title: 'Curso de Especialización',
          price: '250.00',
          currency: 'BOB',
          status: 'published',
        },
      ]);
      // 2. Sin inscripción activa previa
      mockDb.limit.mockResolvedValueOnce([]);
      // 3. Sin orden pendiente previa
      mockDb.limit.mockResolvedValueOnce([]);

      const fakeOrder = {
        id: 101,
        userId: 1,
        courseId: 10,
        amount: '250.00',
        currency: 'BOB',
        status: 'pending',
      };

      // client.query calls:
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({ rows: [fakeOrder] }) // INSERT INTO orders RETURNING ...
        .mockResolvedValueOnce({}) // INSERT INTO audit_logs
        .mockResolvedValueOnce({}); // COMMIT

      const result = await service.createOrder(1, {
        courseId: 10,
      });

      expect(result.id).toBe(101);
      expect(result.amount).toBe('250.00');
      expect(result.status).toBe('pending');
      expect(result.order).toEqual(fakeOrder);
    });
  });

  describe('executeEnrollmentUpsert (privado via confirmación)', () => {
    it('debe ejecutar el upsert con ON CONFLICT para reactivar inscripción cancelada', async () => {
      // Llamamos a confirmManualPayment para verificar que la transacción ejecuta el upsert de enrollments
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({
          // SELECT ... FOR UPDATE
          rowCount: 1,
          rows: [{ id: 101, user_id: 1, course_id: 10, status: 'pending' }],
        })
        .mockResolvedValueOnce({}) // UPDATE orders SET status = 'paid'
        .mockResolvedValueOnce({
          // INSERT INTO enrollments ... ON CONFLICT DO UPDATE
          rowCount: 1,
          rows: [{ id: 55 }],
        })
        .mockResolvedValueOnce({}) // INSERT INTO audit_logs
        .mockResolvedValueOnce({}); // COMMIT

      const res = await service.confirmManualPayment(101, 999, {
        receiptUrl: 'https://recibo.com/1.pdf',
      });

      expect(res.enrollmentId).toBe(55);

      // Verificar que el query de enrollments contiene ON CONFLICT y WHERE status = 'cancelled'
      const enrollQueryCall = mockClient.query.mock.calls.find((call: any[]) =>
        call[0]?.includes('INSERT INTO enrollments'),
      );
      expect(enrollQueryCall).toBeDefined();
      expect(enrollQueryCall[0]).toContain('ON CONFLICT (user_id, course_id) DO UPDATE');
      expect(enrollQueryCall[0]).toContain("WHERE enrollments.status = 'cancelled'");
    });
  });

  describe('submitOrderReceipt y paymentSettings', () => {
    it('debe impedir subir comprobante de una orden que pertenece a otro usuario', async () => {
      mockPool.query.mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ id: 10, user_id: 99, course_id: 5, amount: '250.00', currency: 'BOB', status: 'pending' }],
      });

      await expect(
        service.submitOrderReceipt(10, 1, { receiptUrl: 'https://ejemplo.com/recibo.jpg' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('debe actualizar comprobante y facturación y notificar a los administradores activos', async () => {
      mockPool.query
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [
            {
              id: 10,
              user_id: 1,
              course_id: 5,
              amount: '250.00',
              currency: 'BOB',
              status: 'pending',
              course_title: 'Finanzas Aplicadas',
            },
          ],
        })
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [
            {
              id: 10,
              userId: 1,
              courseId: 5,
              receiptUrl: 'https://ejemplo.com/comprobante.png',
              billingNit: '1234567',
              billingName: 'Juan Pérez',
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [{ id: 50 }, { id: 51 }] }) // admins activos
        .mockResolvedValueOnce({ rows: [{ full_name: 'Juan Pérez', email: 'juan@demo.com' }] }); // estudiante

      const res = await service.submitOrderReceipt(10, 1, {
        receiptUrl: 'https://ejemplo.com/comprobante.png',
        billingNit: '1234567',
        billingName: 'Juan Pérez',
      });

      expect(res.order.billingNit).toBe('1234567');
      expect(res.order.billingName).toBe('Juan Pérez');
      expect(mockNotifications.createNotificationsForUsers).toHaveBeenCalledWith(
        [50, 51],
        expect.objectContaining({
          type: 'payment_receipt_uploaded',
          link: 'admin',
        }),
      );
    });

    it('debe devolver configuración de pago por defecto si la tabla aún no tiene filas', async () => {
      mockPool.query.mockResolvedValueOnce({ rowCount: 0, rows: [] });

      const settings = await service.getPaymentSettings();

      expect(settings.paymentDeadlineHours).toBe(48);
      expect(settings.bankName).toContain('BNB');
    });
  });

  describe('getOrderReceipt', () => {
    it('debe retornar recibo interno con número de venta y aviso sin valor fiscal para orden pagada', async () => {
      mockPool.query
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [
            {
              id: 12,
              userId: 1,
              courseId: 5,
              amount: '350.00',
              currency: 'BOB',
              status: 'paid',
              saleNumber: 7,
              billingNit: '1234567',
              billingName: 'Juan Pérez',
              issuedAt: new Date('2026-12-20T15:00:00Z'),
              buyerName: 'Juan Pérez',
              buyerEmail: 'juan@demo.com',
              courseTitle: 'Auditoría Interna Básica',
              courseSlug: 'auditoria-interna-basica',
            },
          ],
        })
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [{ accountHolder: 'EducaSuite 360 S.R.L.' }],
        });

      const receipt = await service.getOrderReceipt(12, { id: 1, role: 'estudiante' });

      expect(receipt.saleNumber).toBe(7);
      expect(receipt.formattedSaleNumber).toBe('VTA-000007');
      expect(receipt.companyName).toBe('EducaSuite 360 S.R.L.');
      expect(receipt.legalDisclaimer.toLowerCase()).toContain('sin valor fiscal');
    });
  });

  describe('getSalesBook y getSalesBookCsv', () => {
    it('debe filtrar ventas, calcular totales y exportar CSV con todas las columnas', async () => {
      mockPool.query
        .mockResolvedValueOnce({
          rows: [
            {
              id: 21,
              saleNumber: 12,
              saleDate: '2026-12-20T14:00:00Z',
              userId: 3,
              studentName: 'Ana López',
              studentEmail: 'ana@demo.com',
              billingNit: '7788990',
              billingName: 'Ana López S.R.L.',
              courseId: 8,
              courseTitle: 'Marketing Digital B2B',
              amount: '350.00',
              currency: 'BOB',
              status: 'paid',
            },
          ],
        })
        .mockResolvedValueOnce({
          rows: [{ id: 8, title: 'Marketing Digital B2B' }],
        });

      const book = await service.getSalesBook({
        from: '2026-12-01',
        to: '2026-12-31',
        courseId: 8,
        status: 'paid',
      });

      expect(book.totals.totalCount).toBe(1);
      expect(book.totals.paidCount).toBe(1);
      expect(book.totals.totalAmountBob).toBe(350);
      expect(book.items[0].formattedSaleNumber).toBe('VTA-000012');

      mockPool.query
        .mockResolvedValueOnce({
          rows: [
            {
              id: 21,
              saleNumber: 12,
              saleDate: '2026-12-20T14:00:00Z',
              userId: 3,
              studentName: 'Ana López',
              studentEmail: 'ana@demo.com',
              billingNit: '7788990',
              billingName: 'Ana López S.R.L.',
              courseId: 8,
              courseTitle: 'Marketing Digital B2B',
              amount: '350.00',
              currency: 'BOB',
              status: 'paid',
            },
          ],
        })
        .mockResolvedValueOnce({
          rows: [{ id: 8, title: 'Marketing Digital B2B' }],
        });

      const csv = await service.getSalesBookCsv({ status: 'paid' });
      expect(csv).toContain('"Fecha","N° de Venta","Estudiante","NIT","Razón Social","Curso","Monto","Estado"');
      expect(csv).toContain('"2026-12-20","VTA-000012","Ana López","7788990","Ana López S.R.L.","Marketing Digital B2B","350.00 BOB","Pagado"');
    });
  });

  describe('refundOrder', () => {
    it('debe impedir reembolsar una orden que no está pagada o ya fue reembolsada', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [{ id: 15, user_id: 2, course_id: 5, amount: '250.00', currency: 'BOB', status: 'refunded' }],
        })
        .mockResolvedValueOnce({}); // ROLLBACK

      await expect(
        service.refundOrder(15, 99, { reason: 'Solicitud de devolución' }),
      ).rejects.toThrow(BadRequestException);

      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [{ id: 16, user_id: 2, course_id: 5, amount: '250.00', currency: 'BOB', status: 'pending' }],
        })
        .mockResolvedValueOnce({}); // ROLLBACK

      await expect(
        service.refundOrder(16, 99, { reason: 'Solicitud de devolución' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('debe reembolsar orden pagada, retirar acceso, registrar en bitácora y notificar al estudiante', async () => {
      mockClient.query
        .mockResolvedValueOnce({}) // BEGIN
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [
            {
              id: 20,
              user_id: 7,
              course_id: 11,
              amount: '350.00',
              currency: 'BOB',
              status: 'paid',
              sale_number: 5,
              course_title: 'Auditoría Interna Básica',
            },
          ],
        })
        .mockResolvedValueOnce({ rowCount: 0, rows: [] }) // SELECT refunds WHERE order_id = $1
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [
            {
              id: 3,
              orderId: 20,
              userId: 7,
              courseId: 11,
              amount: '350.00',
              currency: 'BOB',
              reason: 'Pago duplicado reportado por el estudiante',
              refundedBy: 99,
            },
          ],
        }) // INSERT INTO refunds
        .mockResolvedValueOnce({}) // UPDATE orders SET status = 'refunded'
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 44 }] }) // UPDATE enrollments SET status = 'cancelled'
        .mockResolvedValueOnce({ rowCount: 1, rows: [{ id: 9, invoice_number: 'FAC-001' }] }) // UPDATE invoices SET needs_review = true
        .mockResolvedValueOnce({}) // INSERT INTO audit_logs
        .mockResolvedValueOnce({}); // COMMIT

      const res = await service.refundOrder(20, 99, {
        reason: 'Pago duplicado reportado por el estudiante',
      });

      expect(res.orderId).toBe(20);
      expect(res.cancelledEnrollmentId).toBe(44);
      expect(res.refund.reason).toBe('Pago duplicado reportado por el estudiante');

      const auditCall = mockClient.query.mock.calls.find((call: any[]) =>
        call[0]?.includes('INSERT INTO audit_logs'),
      );
      expect(auditCall).toBeDefined();
      expect(auditCall[1]).toContain('order.refunded');
      expect(JSON.parse(auditCall[1][4]).invoiceMarkedForReview).toBe(true);

      expect(mockNotifications.createNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 7,
          type: 'order_refunded',
          link: 'my-orders',
        }),
      );
    });
  });

  describe('registerInvoice y voidInvoice', () => {
    it('debe rechazar registrar factura en una orden no pagada', async () => {
      mockPool.query.mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ id: 30, user_id: 7, status: 'pending', amount: '200.00', currency: 'BOB' }],
      });

      await expect(
        service.registerInvoice(30, 99, {
          invoiceNumber: 'FAC-100',
          fileUrl: 'https://ejemplo.com/fac-100.pdf',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('debe registrar factura en orden pagada, guardar bitácora y notificar por app y correo', async () => {
      mockPool.query
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [
            {
              id: 31,
              user_id: 7,
              status: 'paid',
              amount: '250.00',
              currency: 'BOB',
              course_title: 'Finanzas Aplicadas',
              user_full_name: 'Juan Pérez',
              user_email: 'juan@demo.com',
            },
          ],
        })
        .mockResolvedValueOnce({ rowCount: 0, rows: [] }) // SELECT existing invoice
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [
            {
              id: 5,
              orderId: 31,
              invoiceNumber: 'FAC-000123',
              issuedAt: new Date('2026-12-23T12:00:00Z'),
              status: 'emitida',
              fileUrl: 'https://ejemplo.com/fac-123.pdf',
              needsReview: false,
            },
          ],
        }) // INSERT INTO invoices
        .mockResolvedValueOnce({}); // INSERT INTO audit_logs

      const res = await service.registerInvoice(31, 99, {
        invoiceNumber: 'FAC-000123',
        fileUrl: 'https://ejemplo.com/fac-123.pdf',
      });

      expect(res.invoice.invoiceNumber).toBe('FAC-000123');
      expect(res.invoice.status).toBe('emitida');

      const auditCall = mockPool.query.mock.calls.find((call: any[]) =>
        call[0]?.includes('INSERT INTO audit_logs'),
      );
      expect(auditCall).toBeDefined();
      expect(auditCall[1]).toContain('invoice.issued');

      expect(mockNotifications.createNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 7,
          type: 'invoice_issued',
          link: 'my-orders',
        }),
      );
      expect(mockEmailService.sendInvoiceIssuedEmail).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'juan@demo.com',
          invoiceNumber: 'FAC-000123',
        }),
      );
    });

    it('debe anular una factura emitida con motivo obligatorio y rechazar si ya fue anulada', async () => {
      mockPool.query
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [{ id: 5, order_id: 31, invoice_number: 'FAC-000123', status: 'emitida' }],
        })
        .mockResolvedValueOnce({
          rowCount: 1,
          rows: [
            {
              id: 5,
              orderId: 31,
              invoiceNumber: 'FAC-000123',
              status: 'anulada',
              needsReview: false,
              voidedBy: 99,
              voidReason: 'Error en NIT del comprador',
            },
          ],
        }) // UPDATE invoices
        .mockResolvedValueOnce({}); // INSERT INTO audit_logs

      const voided = await service.voidInvoice(31, 99, { reason: 'Error en NIT del comprador' });
      expect(voided.invoice.status).toBe('anulada');
      expect(voided.invoice.voidReason).toBe('Error en NIT del comprador');

      mockPool.query.mockResolvedValueOnce({
        rowCount: 1,
        rows: [{ id: 5, order_id: 31, invoice_number: 'FAC-000123', status: 'anulada' }],
      });

      await expect(
        service.voidInvoice(31, 99, { reason: 'Intento duplicado' }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
