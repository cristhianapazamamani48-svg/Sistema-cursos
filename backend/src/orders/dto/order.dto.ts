import { z } from 'zod';
import { transactionProviderValues } from '../../database/schema/orders.schema';

const receiptOrMediaSchema = z
  .string()
  .trim()
  .max(5_000_000, 'El archivo o enlace es demasiado grande')
  .refine(
    (val) =>
      val === '' ||
      /^https?:\/\/\S+$/i.test(val) ||
      /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(val) ||
      /^data:application\/pdf;base64,[A-Za-z0-9+/=]+$/i.test(val),
    'Debe ser una URL válida (http/https) o una imagen/PDF válido',
  );

export const createOrderSchema = z.object({
  courseId: z.coerce.number().positive('ID de curso inválido'),
  billingNit: z.string().trim().max(40, 'NIT/CI demasiado largo').optional().or(z.literal('')),
  billingName: z.string().trim().max(160, 'Razón social demasiado larga').optional().or(z.literal('')),
  receiptUrl: receiptOrMediaSchema.optional(),
});
export type CreateOrderDto = z.infer<typeof createOrderSchema>;

export const submitOrderReceiptSchema = z.object({
  receiptUrl: receiptOrMediaSchema.refine((val) => val.length > 0, 'Debes adjuntar el comprobante de pago'),
  billingNit: z.string().trim().max(40, 'NIT/CI demasiado largo').optional().or(z.literal('')),
  billingName: z.string().trim().max(160, 'Razón social demasiado larga').optional().or(z.literal('')),
});
export type SubmitOrderReceiptDto = z.infer<typeof submitOrderReceiptSchema>;

export const updatePaymentSettingsSchema = z.object({
  bankName: z.string().trim().min(2, 'El nombre del banco es obligatorio').max(120),
  accountNumber: z.string().trim().min(2, 'El número de cuenta es obligatorio').max(120),
  accountHolder: z.string().trim().min(2, 'El titular de la cuenta es obligatorio').max(160),
  accountType: z.string().trim().min(2, 'El tipo de cuenta es obligatorio').max(80),
  qrImageUrl: receiptOrMediaSchema.nullable().optional(),
  paymentDeadlineHours: z.coerce.number().int().min(1, 'Mínimo 1 hora').max(720, 'Máximo 720 horas'),
  instructions: z.string().trim().min(5, 'Las instrucciones son obligatorias').max(2000),
});
export type UpdatePaymentSettingsDto = z.infer<typeof updatePaymentSettingsSchema>;

export const confirmManualPaymentSchema = z.object({
  receiptUrl: receiptOrMediaSchema.optional(),
  notes: z.string().optional(),
});
export type ConfirmManualPaymentDto = z.infer<typeof confirmManualPaymentSchema>;

export const webhookPaymentSchema = z.object({
  orderId: z.coerce.number().positive(),
  provider: z.enum(transactionProviderValues),
  providerReference: z.string().min(1, 'Referencia del proveedor requerida'),
  status: z.enum(['completed', 'failed']),
  rawResponse: z.record(z.any()).optional(),
});
export type WebhookPaymentDto = z.infer<typeof webhookPaymentSchema>;

export const adminEnrollSchema = z.object({
  userId: z.coerce.number().positive(),
  courseId: z.coerce.number().positive(),
});
export type AdminEnrollDto = z.infer<typeof adminEnrollSchema>;

export const rejectOrderSchema = z.object({
  reason: z.string().min(5, 'El motivo debe tener al menos 5 caracteres'),
});
export type RejectOrderDto = z.infer<typeof rejectOrderSchema>;

export const refundOrderSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, 'El motivo del reembolso debe tener al menos 5 caracteres')
    .max(1000, 'El motivo no puede superar los 1000 caracteres'),
});
export type RefundOrderDto = z.infer<typeof refundOrderSchema>;

export const registerInvoiceSchema = z.object({
  invoiceNumber: z
    .string()
    .trim()
    .min(1, 'El número de factura es obligatorio')
    .max(80, 'El número de factura es demasiado largo'),
  issuedAt: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => !val || !Number.isNaN(new Date(val).getTime()),
      'Fecha de emisión inválida',
    ),
  fileUrl: receiptOrMediaSchema.refine(
    (val) => val.length > 0,
    'Debes adjuntar el PDF, imagen o enlace de la factura',
  ),
});
export type RegisterInvoiceDto = z.infer<typeof registerInvoiceSchema>;

export const voidInvoiceSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, 'El motivo de anulación debe tener al menos 5 caracteres')
    .max(1000, 'El motivo de anulación no puede superar los 1000 caracteres'),
});
export type VoidInvoiceDto = z.infer<typeof voidInvoiceSchema>;
