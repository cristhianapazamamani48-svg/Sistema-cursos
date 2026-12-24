import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  renderWelcomeEmail,
  renderPaymentConfirmedEmail,
  renderPaymentRejectedEmail,
  renderRefundEmail,
  renderCertificateIssuedEmail,
  renderPasswordResetEmail,
  renderEmailVerificationEmail,
  renderInvoiceIssuedEmail,
} from './email.templates';

export interface SendEmailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(private readonly configService: ConfigService) {}

  /**
   * Envía un correo utilizando el adaptador configurado en EMAIL_PROVIDER.
   * Si no hay proveedor configurado (o falta EMAIL_API_KEY), registra el correo en logs sin fallar.
   */
  async sendMail(payload: SendEmailPayload): Promise<{ delivered: boolean; mode: string }> {
    const provider = (this.configService.get<string>('EMAIL_PROVIDER', 'none') || 'none')
      .trim()
      .toLowerCase();
    const apiKey = (this.configService.get<string>('EMAIL_API_KEY') || '').trim();
    const from = (
      this.configService.get<string>('EMAIL_FROM') || 'EducaSuite 360 <no-reply@educasuite.local>'
    ).trim();

    if (!payload.to || !payload.to.includes('@')) {
      this.logger.warn(`Correo omitido por destinatario inválido: "${payload.to}"`);
      return { delivered: false, mode: 'skipped' };
    }

    if (provider === 'none' || provider === 'log' || !apiKey) {
      this.logger.log(
        `[Email Log] Para: ${payload.to} | Asunto: "${payload.subject}" | Resumen: ${payload.text}`,
      );
      return { delivered: false, mode: 'log' };
    }

    try {
      if (provider === 'resend') {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from,
            to: [payload.to],
            subject: payload.subject,
            html: payload.html,
            text: payload.text,
          }),
        });

        if (!res.ok) {
          const detail = await res.text().catch(() => '');
          this.logger.warn(`Resend devolvió ${res.status} al enviar a ${payload.to}: ${detail}`);
          return { delivered: false, mode: 'resend' };
        }

        return { delivered: true, mode: 'resend' };
      }

      if (provider === 'sendgrid') {
        const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            personalizations: [{ to: [{ email: payload.to }] }],
            from: { email: from.match(/<([^>]+)>/)?.[1] || from },
            subject: payload.subject,
            content: [
              { type: 'text/plain', value: payload.text },
              { type: 'text/html', value: payload.html },
            ],
          }),
        });

        if (!res.ok) {
          const detail = await res.text().catch(() => '');
          this.logger.warn(`SendGrid devolvió ${res.status} al enviar a ${payload.to}: ${detail}`);
          return { delivered: false, mode: 'sendgrid' };
        }

        return { delivered: true, mode: 'sendgrid' };
      }

      this.logger.log(
        `[Email Log - proveedor "${provider}" sin adaptador] Para: ${payload.to} | Asunto: "${payload.subject}"`,
      );
      return { delivered: false, mode: 'log' };
    } catch (err) {
      this.logger.warn(
        `Error al enviar correo a ${payload.to} (${payload.subject}): ${(err as Error)?.message}`,
      );
      return { delivered: false, mode: provider };
    }
  }

  async sendWelcomeEmail(params: { to: string; fullName: string }) {
    const rendered = renderWelcomeEmail({ fullName: params.fullName });
    return this.sendMail({ to: params.to, ...rendered });
  }

  async sendPaymentConfirmedEmail(params: {
    to: string;
    fullName: string;
    courseTitle: string;
    amount: string | number;
    currency: string;
    saleNumber?: number | null;
  }) {
    const rendered = renderPaymentConfirmedEmail(params);
    return this.sendMail({ to: params.to, ...rendered });
  }

  async sendPaymentRejectedEmail(params: {
    to: string;
    fullName: string;
    courseTitle: string;
    reason?: string | null;
  }) {
    const rendered = renderPaymentRejectedEmail(params);
    return this.sendMail({ to: params.to, ...rendered });
  }

  async sendRefundEmail(params: {
    to: string;
    fullName: string;
    courseTitle: string;
    orderId: number;
    amount: string | number;
    currency: string;
    reason: string;
  }) {
    const rendered = renderRefundEmail(params);
    return this.sendMail({ to: params.to, ...rendered });
  }

  async sendCertificateIssuedEmail(params: {
    to: string;
    fullName: string;
    courseTitle: string;
    code: string;
    workloadHours: number;
  }) {
    const frontendUrl = (this.configService.get<string>('FRONTEND_URL') || '').replace(/\/+$/, '');
    const verifyUrl = frontendUrl
      ? `${frontendUrl}?verify=${encodeURIComponent(params.code)}`
      : undefined;
    const rendered = renderCertificateIssuedEmail({
      fullName: params.fullName,
      courseTitle: params.courseTitle,
      code: params.code,
      workloadHours: params.workloadHours,
      verifyUrl,
    });
    return this.sendMail({ to: params.to, ...rendered });
  }

  async sendPasswordResetEmail(params: { to: string; fullName: string; resetUrl: string }) {
    const rendered = renderPasswordResetEmail({
      fullName: params.fullName,
      resetUrl: params.resetUrl,
      expiresMinutes: 60,
    });
    return this.sendMail({ to: params.to, ...rendered });
  }

  async sendEmailVerificationEmail(params: { to: string; fullName: string; verifyUrl: string }) {
    const rendered = renderEmailVerificationEmail({
      fullName: params.fullName,
      verifyUrl: params.verifyUrl,
      expiresMinutes: 60,
    });
    return this.sendMail({ to: params.to, ...rendered });
  }

  async sendInvoiceIssuedEmail(params: {
    to: string;
    fullName: string;
    courseTitle: string;
    invoiceNumber: string;
    amount: string | number;
    currency: string;
    issuedAt: string;
    invoiceUrl?: string | null;
  }) {
    const rendered = renderInvoiceIssuedEmail(params);
    return this.sendMail({ to: params.to, ...rendered });
  }
}
