import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  Res,
  UseGuards,
  ParseIntPipe,
  BadRequestException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';
import { OrdersService } from './orders.service';
import {
  CreateOrderDto,
  createOrderSchema,
  SubmitOrderReceiptDto,
  submitOrderReceiptSchema,
  UpdatePaymentSettingsDto,
  updatePaymentSettingsSchema,
  ConfirmManualPaymentDto,
  confirmManualPaymentSchema,
  WebhookPaymentDto,
  webhookPaymentSchema,
  AdminEnrollDto,
  adminEnrollSchema,
  RejectOrderDto,
  rejectOrderSchema,
  RefundOrderDto,
  refundOrderSchema,
  RegisterInvoiceDto,
  registerInvoiceSchema,
  VoidInvoiceDto,
  voidInvoiceSchema,
} from './dto/order.dto';
import { SessionGuard } from '../auth/guards/session.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { User } from '../database/schema/users.schema';

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  // 1. Crear orden (Estudiante autenticado)
  @Post()
  @UseGuards(SessionGuard)
  async createOrder(@Body() body: unknown, @CurrentUser() user: User) {
    const parseResult = createOrderSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException({
        message: 'Datos de orden inválidos',
        errors: parseResult.error.format(),
      });
    }
    return this.ordersService.createOrder(user.id, parseResult.data);
  }

  // 2. Mis órdenes (Estudiante autenticado)
  @Get('my')
  @UseGuards(SessionGuard)
  async findMyOrders(@CurrentUser() user: User) {
    return this.ordersService.findUserOrders(user.id);
  }

  // 2b. Obtener configuración / instrucciones de pago (usuarios autenticados)
  @Get('payment-settings')
  @UseGuards(SessionGuard)
  async getPaymentSettings() {
    return this.ordersService.getPaymentSettings();
  }

  // 2c. Actualizar configuración de pago (Admin / Superadmin)
  @Patch('payment-settings')
  @UseGuards(SessionGuard, RolesGuard)
  @Roles('admin', 'superadmin')
  async updatePaymentSettings(@Body() body: unknown, @CurrentUser() admin: User) {
    const parseResult = updatePaymentSettingsSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException({
        message: 'Datos de configuración de pago inválidos',
        errors: parseResult.error.format(),
      });
    }
    return this.ordersService.updatePaymentSettings(admin.id, parseResult.data);
  }

  // 2d. Subir comprobante y datos de facturación a una orden pendiente propia
  @Patch(':id/receipt')
  @UseGuards(SessionGuard)
  async submitReceipt(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: unknown,
    @CurrentUser() user: User,
  ) {
    const parseResult = submitOrderReceiptSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException({
        message: 'Comprobante o datos de facturación inválidos',
        errors: parseResult.error.format(),
      });
    }
    return this.ordersService.submitOrderReceipt(id, user.id, parseResult.data);
  }

  // 2e. Obtener datos del recibo interno imprimible/PDF de una orden confirmada
  @Get(':id/receipt-data')
  @UseGuards(SessionGuard)
  async getOrderReceipt(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: User,
  ) {
    return this.ordersService.getOrderReceipt(id, user);
  }

  // 3. Confirmar pago manual con comprobante (Admin / Superadmin)
  @Post(':id/confirm-manual')
  @UseGuards(SessionGuard, RolesGuard)
  @Roles('admin', 'superadmin')
  async confirmManualPayment(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: unknown,
    @CurrentUser() admin: User,
  ) {
    const parseResult = confirmManualPaymentSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException({
        message: 'Datos de confirmación inválidos',
        errors: parseResult.error.format(),
      });
    }
    return this.ordersService.confirmManualPayment(id, admin.id, parseResult.data);
  }

  // 4. Inscripción manual directa sin orden (Admin / Superadmin)
  @Post('admin/enroll')
  @UseGuards(SessionGuard, RolesGuard)
  @Roles('admin', 'superadmin')
  async adminEnroll(
    @Body() body: unknown,
    @CurrentUser() admin: User,
  ) {
    const parseResult = adminEnrollSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException({
        message: 'Datos de inscripción inválidos',
        errors: parseResult.error.format(),
      });
    }
    return this.ordersService.adminEnrollUser(admin.id, parseResult.data);
  }

  // 5. Listar todas las órdenes (Admin / Superadmin)
  @Get('admin/all')
  @UseGuards(SessionGuard, RolesGuard)
  @Roles('admin', 'superadmin')
  async findAllOrdersAdmin() {
    return this.ordersService.findAllOrdersAdmin();
  }

  // 5b. Libro de ventas filtrado con totales (Solo Admin / Superadmin)
  @Get('admin/sales-book')
  @UseGuards(SessionGuard, RolesGuard)
  @Roles('admin', 'superadmin')
  async getSalesBook(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('courseId') courseId?: string,
    @Query('status') status?: string,
  ) {
    return this.ordersService.getSalesBook({
      from,
      to,
      courseId: courseId ? Number(courseId) : undefined,
      status,
    });
  }

  // 5c. Exportación a CSV del libro de ventas (Solo Admin / Superadmin)
  @Get('admin/sales-book/csv')
  @UseGuards(SessionGuard, RolesGuard)
  @Roles('admin', 'superadmin')
  async exportSalesBookCsv(
    @Res() res: Response,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('courseId') courseId?: string,
    @Query('status') status?: string,
  ) {
    const csv = await this.ordersService.getSalesBookCsv({
      from,
      to,
      courseId: courseId ? Number(courseId) : undefined,
      status,
    });

    const today = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="libro-ventas-${today}.csv"`);
    res.send('\uFEFF' + csv);
  }

  // 6. Rechazar orden pendiente (Admin / Superadmin)
  @Patch(':id/reject')
  @UseGuards(SessionGuard, RolesGuard)
  @Roles('admin', 'superadmin')
  async rejectOrder(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: unknown,
    @CurrentUser() admin: User,
  ) {
    const parseResult = rejectOrderSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException({
        message: 'Datos de rechazo inválidos',
        errors: parseResult.error.format(),
      });
    }
    return this.ordersService.rejectOrder(id, admin.id, parseResult.data);
  }

  // 6b. Reembolsar orden pagada con motivo obligatorio (Solo Admin / Superadmin)
  @Post(':id/refund')
  @UseGuards(SessionGuard, RolesGuard)
  @Roles('admin', 'superadmin')
  async refundOrder(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: unknown,
    @CurrentUser() admin: User,
  ) {
    const parseResult = refundOrderSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException({
        message: 'Motivo de reembolso inválido (mínimo 5 caracteres)',
        errors: parseResult.error.format(),
      });
    }
    return this.ordersService.refundOrder(id, admin.id, parseResult.data);
  }

  // 6c. Registrar factura emitida para una orden pagada (Solo Admin / Superadmin)
  @Post(':id/invoice')
  @UseGuards(SessionGuard, RolesGuard)
  @Roles('admin', 'superadmin')
  async registerInvoice(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: unknown,
    @CurrentUser() admin: User,
  ) {
    const parseResult = registerInvoiceSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException({
        message:
          parseResult.error.issues[0]?.message || 'Datos de factura inválidos',
        errors: parseResult.error.format(),
      });
    }
    return this.ordersService.registerInvoice(id, admin.id, parseResult.data);
  }

  // 6d. Anular factura emitida con motivo obligatorio (Solo Admin / Superadmin)
  @Patch(':id/invoice/void')
  @UseGuards(SessionGuard, RolesGuard)
  @Roles('admin', 'superadmin')
  async voidInvoice(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: unknown,
    @CurrentUser() admin: User,
  ) {
    const parseResult = voidInvoiceSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException({
        message:
          parseResult.error.issues[0]?.message || 'Motivo de anulación inválido',
        errors: parseResult.error.format(),
      });
    }
    return this.ordersService.voidInvoice(id, admin.id, parseResult.data);
  }

  // 7. Webhook desactivado: pendiente de firma HMAC y pasarela
  @Post('webhook')
  async handleWebhook() {
    // pendiente de firma HMAC y pasarela
    throw new HttpException(
      {
        statusCode: HttpStatus.NOT_IMPLEMENTED,
        message: 'Webhook de pagos desactivado. Pendiente de firma HMAC y configuración de pasarela.',
      },
      HttpStatus.NOT_IMPLEMENTED,
    );
  }
}
