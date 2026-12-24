import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { EmailService } from './email.service';
import {
  renderWelcomeEmail,
  renderPaymentConfirmedEmail,
  renderPaymentRejectedEmail,
  renderRefundEmail,
  renderCertificateIssuedEmail,
} from './email.templates';

describe('EmailService', () => {
  const buildService = async (env: Record<string, string | undefined>) => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EmailService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string, def?: any) => (key in env ? env[key] : def)),
          },
        },
      ],
    }).compile();

    return module.get<EmailService>(EmailService);
  };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('debe registrar el correo en logs sin fallar cuando no hay proveedor configurado', async () => {
    const service = await buildService({
      EMAIL_PROVIDER: 'none',
      EMAIL_API_KEY: undefined,
    });

    const result = await service.sendWelcomeEmail({
      to: 'estudiante@demo.com',
      fullName: 'Estudiante Demo',
    });

    expect(result).toEqual({ delivered: false, mode: 'log' });
  });

  it('debe enviar el correo mediante el adaptador Resend cuando está configurado', async () => {
    const fetchMock = jest
      .spyOn(global, 'fetch' as any)
      .mockResolvedValue({ ok: true, status: 200 } as Response);

    const service = await buildService({
      EMAIL_PROVIDER: 'resend',
      EMAIL_API_KEY: 're_test_123456',
      EMAIL_FROM: 'EducaSuite 360 <no-reply@educasuite.com>',
    });

    const result = await service.sendPaymentConfirmedEmail({
      to: 'ana@demo.com',
      fullName: 'Ana López',
      courseTitle: 'Finanzas Aplicadas',
      amount: 350,
      currency: 'BOB',
      saleNumber: 14,
    });

    expect(result).toEqual({ delivered: true, mode: 'resend' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.resend.com/emails');
  });

  it('no debe lanzar excepción si el proveedor HTTP falla', async () => {
    jest.spyOn(global, 'fetch' as any).mockRejectedValue(new Error('Network down'));

    const service = await buildService({
      EMAIL_PROVIDER: 'sendgrid',
      EMAIL_API_KEY: 'sg_test_123456',
    });

    const result = await service.sendRefundEmail({
      to: 'ana@demo.com',
      fullName: 'Ana López',
      courseTitle: 'Finanzas Aplicadas',
      orderId: 25,
      amount: 350,
      currency: 'BOB',
      reason: 'Solicitud dentro de plazo',
    });

    expect(result).toEqual({ delivered: false, mode: 'sendgrid' });
  });

  it('debe generar las 5 plantillas HTML escapando contenido peligroso', () => {
    const welcome = renderWelcomeEmail({ fullName: '<script>alert(1)</script>' });
    expect(welcome.html).not.toContain('<script>');
    expect(welcome.html).toContain('&lt;script&gt;');

    const paid = renderPaymentConfirmedEmail({
      fullName: 'Ana',
      courseTitle: 'Excel Avanzado',
      amount: 200,
      currency: 'BOB',
      saleNumber: 3,
    });
    expect(paid.html).toContain('VTA-000003');

    const rejected = renderPaymentRejectedEmail({
      fullName: 'Ana',
      courseTitle: 'Excel Avanzado',
      reason: 'Comprobante ilegible',
    });
    expect(rejected.html).toContain('Comprobante ilegible');

    const refund = renderRefundEmail({
      fullName: 'Ana',
      courseTitle: 'Excel Avanzado',
      orderId: 9,
      amount: 200,
      currency: 'BOB',
      reason: 'Pago duplicado',
    });
    expect(refund.html).toContain('#9');

    const cert = renderCertificateIssuedEmail({
      fullName: 'Ana',
      courseTitle: 'Excel Avanzado',
      code: 'CERT-2026-ABCD-1234',
      workloadHours: 40,
      verifyUrl: 'https://educasuite.com?verify=CERT-2026-ABCD-1234',
    });
    expect(cert.html).toContain('CERT-2026-ABCD-1234');
  });
});
