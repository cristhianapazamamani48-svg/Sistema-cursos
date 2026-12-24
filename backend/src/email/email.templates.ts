function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapEmailLayout(params: {
  title: string;
  badge: string;
  bodyHtml: string;
  footerNote?: string;
}): string {
  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(params.title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F4F5F7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#2B2D33;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F4F5F7;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background-color:#FFFFFF;border:1px solid #E4E6EA;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="background-color:#2B2D33;padding:24px 28px;border-bottom:3px solid #F2412C;">
              <div style="font-size:11px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;color:#F2412C;margin-bottom:4px;">
                ${escapeHtml(params.badge)}
              </div>
              <div style="font-size:20px;font-weight:800;color:#FFFFFF;margin:0;">
                EducaSuite 360
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;font-size:14px;line-height:1.6;color:#2B2D33;">
              ${params.bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="background-color:#FAFAFB;padding:18px 28px;border-top:1px solid #E4E6EA;font-size:12px;line-height:1.5;color:#636870;">
              ${escapeHtml(params.footerNote || 'Este es un mensaje automático de EducaSuite 360. Por favor no respondas a esta dirección.')}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function renderWelcomeEmail(params: { fullName: string }) {
  const safeName = escapeHtml(params.fullName);
  const subject = 'Bienvenido a EducaSuite 360';
  const text = `Hola ${params.fullName}, tu cuenta en EducaSuite 360 fue creada correctamente. Ya puedes explorar el catálogo de cursos y comenzar tu formación.`;
  const html = wrapEmailLayout({
    title: subject,
    badge: 'Bienvenida',
    bodyHtml: `
      <h1 style="margin:0 0 12px 0;font-size:18px;font-weight:800;color:#2B2D33;">¡Hola, ${safeName}!</h1>
      <p style="margin:0 0 14px 0;color:#555861;">
        Te damos la bienvenida a <strong>EducaSuite 360</strong>. Tu cuenta ya está activa y lista para que explores nuestro catálogo de cursos, guardes tu avance en tiempo real y obtengas certificados digitales verificables.
      </p>
      <div style="background-color:#F8F9FA;border:1px solid #E4E6EA;border-radius:12px;padding:14px 16px;font-size:13px;color:#2B2D33;">
        Ingresa a la plataforma con tu correo registrado para comenzar tu primera capacitación.
      </div>
    `,
  });
  return { subject, html, text };
}

export function renderPaymentConfirmedEmail(params: {
  fullName: string;
  courseTitle: string;
  amount: string | number;
  currency: string;
  saleNumber?: number | null;
}) {
  const safeName = escapeHtml(params.fullName);
  const safeCourse = escapeHtml(params.courseTitle);
  const saleCode = params.saleNumber ? `VTA-${String(params.saleNumber).padStart(6, '0')}` : null;
  const subject = `Pago confirmado: ${params.courseTitle}`;
  const text = `Hola ${params.fullName}, confirmamos tu pago de ${params.amount} ${params.currency} por "${params.courseTitle}"${saleCode ? ` (Recibo interno ${saleCode})` : ''}. Tu inscripción ya está activa.`;

  const html = wrapEmailLayout({
    title: subject,
    badge: 'Pago Confirmado',
    bodyHtml: `
      <h1 style="margin:0 0 12px 0;font-size:18px;font-weight:800;color:#2B2D33;">Pago confirmado con éxito</h1>
      <p style="margin:0 0 16px 0;color:#555861;">
        Hola <strong>${safeName}</strong>, hemos validado tu pago y tu acceso al curso ya se encuentra habilitado.
      </p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F8F9FA;border:1px solid #E4E6EA;border-radius:12px;padding:14px 16px;font-size:13px;">
        <tr><td style="padding:4px 0;color:#636870;">Curso:</td><td style="padding:4px 0;font-weight:700;text-align:right;">${safeCourse}</td></tr>
        <tr><td style="padding:4px 0;color:#636870;">Monto:</td><td style="padding:4px 0;font-weight:700;text-align:right;">${escapeHtml(String(params.amount))} ${escapeHtml(params.currency)}</td></tr>
        ${saleCode ? `<tr><td style="padding:4px 0;color:#636870;">N° de venta interno:</td><td style="padding:4px 0;font-weight:700;text-align:right;">${escapeHtml(saleCode)}</td></tr>` : ''}
      </table>
      <p style="margin:16px 0 0 0;font-size:13px;color:#555861;">
        Puedes descargar tu recibo interno (sin valor fiscal) desde la sección <strong>Mis Pagos</strong>.
      </p>
    `,
  });
  return { subject, html, text };
}

export function renderPaymentRejectedEmail(params: {
  fullName: string;
  courseTitle: string;
  reason?: string | null;
}) {
  const safeName = escapeHtml(params.fullName);
  const safeCourse = escapeHtml(params.courseTitle);
  const safeReason = params.reason?.trim() ? escapeHtml(params.reason.trim()) : 'No especificado';
  const subject = `Pago rechazado: ${params.courseTitle}`;
  const text = `Hola ${params.fullName}, tu comprobante de pago para "${params.courseTitle}" fue rechazado. Motivo: ${params.reason || 'No especificado'}.`;

  const html = wrapEmailLayout({
    title: subject,
    badge: 'Pago Rechazado',
    bodyHtml: `
      <h1 style="margin:0 0 12px 0;font-size:18px;font-weight:800;color:#2B2D33;">No pudimos validar tu pago</h1>
      <p style="margin:0 0 14px 0;color:#555861;">
        Hola <strong>${safeName}</strong>, tu pago correspondiente al curso <strong>${safeCourse}</strong> fue rechazado durante la revisión administrativa.
      </p>
      <div style="background-color:#FEF2F2;border:1px solid #FECACA;border-radius:12px;padding:14px 16px;font-size:13px;color:#991B1B;">
        <strong>Motivo:</strong> ${safeReason}
      </div>
      <p style="margin:14px 0 0 0;font-size:13px;color:#555861;">
        Si consideras que se trata de un error, revisa tu comprobante desde <strong>Mis Pagos</strong> o comunícate con administración.
      </p>
    `,
  });
  return { subject, html, text };
}

export function renderRefundEmail(params: {
  fullName: string;
  courseTitle: string;
  orderId: number;
  amount: string | number;
  currency: string;
  reason: string;
}) {
  const safeName = escapeHtml(params.fullName);
  const safeCourse = escapeHtml(params.courseTitle);
  const safeReason = escapeHtml(params.reason);
  const subject = `Reembolso procesado — Orden #${params.orderId}`;
  const text = `Hola ${params.fullName}, se procesó el reembolso de la orden #${params.orderId} (${params.courseTitle}) por ${params.amount} ${params.currency}. Motivo: ${params.reason}. El acceso al curso fue retirado.`;

  const html = wrapEmailLayout({
    title: subject,
    badge: 'Reembolso Procesado',
    bodyHtml: `
      <h1 style="margin:0 0 12px 0;font-size:18px;font-weight:800;color:#2B2D33;">Confirmación de reembolso</h1>
      <p style="margin:0 0 14px 0;color:#555861;">
        Hola <strong>${safeName}</strong>, te informamos que se registró el reembolso de tu orden <strong>#${params.orderId}</strong> y se retiró el acceso al curso asociado.
      </p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F8F9FA;border:1px solid #E4E6EA;border-radius:12px;padding:14px 16px;font-size:13px;">
        <tr><td style="padding:4px 0;color:#636870;">Curso:</td><td style="padding:4px 0;font-weight:700;text-align:right;">${safeCourse}</td></tr>
        <tr><td style="padding:4px 0;color:#636870;">Monto:</td><td style="padding:4px 0;font-weight:700;text-align:right;">${escapeHtml(String(params.amount))} ${escapeHtml(params.currency)}</td></tr>
        <tr><td style="padding:4px 0;color:#636870;">Motivo:</td><td style="padding:4px 0;font-weight:700;text-align:right;">${safeReason}</td></tr>
      </table>
    `,
  });
  return { subject, html, text };
}

export function renderCertificateIssuedEmail(params: {
  fullName: string;
  courseTitle: string;
  code: string;
  workloadHours: number;
  verifyUrl?: string;
}) {
  const safeName = escapeHtml(params.fullName);
  const safeCourse = escapeHtml(params.courseTitle);
  const safeCode = escapeHtml(params.code);
  const subject = `Certificado emitido: ${params.courseTitle}`;
  const text = `¡Felicidades ${params.fullName}! Se emitió tu certificado del curso "${params.courseTitle}" (${params.workloadHours} horas). Código de verificación: ${params.code}.`;

  const html = wrapEmailLayout({
    title: subject,
    badge: 'Certificado Emitido',
    bodyHtml: `
      <h1 style="margin:0 0 12px 0;font-size:18px;font-weight:800;color:#2B2D33;">¡Felicidades, ${safeName}!</h1>
      <p style="margin:0 0 16px 0;color:#555861;">
        Has completado satisfactoriamente el curso <strong>${safeCourse}</strong> y tu certificado oficial digital ya se encuentra disponible.
      </p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F8F9FA;border:1px solid #E4E6EA;border-radius:12px;padding:14px 16px;font-size:13px;">
        <tr><td style="padding:4px 0;color:#636870;">Código de acreditación:</td><td style="padding:4px 0;font-weight:800;font-family:monospace;text-align:right;">${safeCode}</td></tr>
        <tr><td style="padding:4px 0;color:#636870;">Carga horaria:</td><td style="padding:4px 0;font-weight:700;text-align:right;">${params.workloadHours} horas académicas</td></tr>
      </table>
      ${
        params.verifyUrl
          ? `<p style="margin:16px 0 0 0;font-size:13px;color:#555861;">Enlace de verificación pública: <a href="${escapeHtml(params.verifyUrl)}" style="color:#F2412C;font-weight:700;">${escapeHtml(params.verifyUrl)}</a></p>`
          : ''
      }
    `,
  });
  return { subject, html, text };
}

export function renderPasswordResetEmail(params: {
  fullName: string;
  resetUrl: string;
  expiresMinutes?: number;
}) {
  const safeName = escapeHtml(params.fullName);
  const safeUrl = escapeHtml(params.resetUrl);
  const mins = params.expiresMinutes ?? 60;
  const subject = 'Restablece tu contraseña — EducaSuite 360';
  const text = `Hola ${params.fullName}, recibimos una solicitud para restablecer tu contraseña. Usa este enlace (válido por ${mins} minutos, un solo uso): ${params.resetUrl}`;

  const html = wrapEmailLayout({
    title: subject,
    badge: 'Recuperación de Clave',
    bodyHtml: `
      <h1 style="margin:0 0 12px 0;font-size:18px;font-weight:800;color:#2B2D33;">Restablecer contraseña</h1>
      <p style="margin:0 0 14px 0;color:#555861;">
        Hola <strong>${safeName}</strong>, recibimos una solicitud para cambiar la contraseña de tu cuenta en EducaSuite 360.
      </p>
      <p style="margin:0 0 18px 0;">
        <a href="${safeUrl}" style="display:inline-block;background-color:#F2412C;color:#FFFFFF;text-decoration:none;font-weight:800;font-size:13px;padding:12px 20px;border-radius:10px;">
          Restablecer mi contraseña
        </a>
      </p>
      <p style="margin:0 0 10px 0;font-size:12px;color:#636870;">
        Este enlace expira en <strong>${mins} minutos</strong> y puede utilizarse una sola vez. Si no solicitaste este cambio, puedes ignorar este mensaje.
      </p>
      <p style="margin:0;font-size:11px;color:#9EA3AC;word-break:break-all;">${safeUrl}</p>
    `,
  });
  return { subject, html, text };
}

export function renderEmailVerificationEmail(params: {
  fullName: string;
  verifyUrl: string;
  expiresMinutes?: number;
}) {
  const safeName = escapeHtml(params.fullName);
  const safeUrl = escapeHtml(params.verifyUrl);
  const mins = params.expiresMinutes ?? 60;
  const subject = 'Verifica tu correo electrónico — EducaSuite 360';
  const text = `Hola ${params.fullName}, confirma tu correo electrónico en EducaSuite 360 con este enlace (válido por ${mins} minutos): ${params.verifyUrl}`;

  const html = wrapEmailLayout({
    title: subject,
    badge: 'Verificación de Correo',
    bodyHtml: `
      <h1 style="margin:0 0 12px 0;font-size:18px;font-weight:800;color:#2B2D33;">Confirma tu correo electrónico</h1>
      <p style="margin:0 0 14px 0;color:#555861;">
        Hola <strong>${safeName}</strong>, haz clic en el siguiente botón para verificar tu dirección de correo en EducaSuite 360.
      </p>
      <p style="margin:0 0 18px 0;">
        <a href="${safeUrl}" style="display:inline-block;background-color:#2B2D33;color:#FFFFFF;text-decoration:none;font-weight:800;font-size:13px;padding:12px 20px;border-radius:10px;">
          Verificar correo electrónico
        </a>
      </p>
      <p style="margin:0 0 10px 0;font-size:12px;color:#636870;">
        El enlace es válido por <strong>${mins} minutos</strong> y de un solo uso.
      </p>
      <p style="margin:0;font-size:11px;color:#9EA3AC;word-break:break-all;">${safeUrl}</p>
    `,
  });
  return { subject, html, text };
}

export function renderInvoiceIssuedEmail(params: {
  fullName: string;
  courseTitle: string;
  invoiceNumber: string;
  amount: string | number;
  currency: string;
  issuedAt: string;
  invoiceUrl?: string | null;
}) {
  const safeName = escapeHtml(params.fullName);
  const safeCourse = escapeHtml(params.courseTitle);
  const safeNumber = escapeHtml(params.invoiceNumber);
  const safeDate = escapeHtml(params.issuedAt);
  const subject = `Factura emitida N° ${params.invoiceNumber} — EducaSuite 360`;
  const text = `Hola ${params.fullName}, se registró tu factura N° ${params.invoiceNumber} correspondiente a "${params.courseTitle}" (${params.amount} ${params.currency}). Puedes verla y descargarla desde la sección "Mis pagos".`;

  const hasHttpLink = Boolean(params.invoiceUrl && /^https?:\/\//i.test(params.invoiceUrl));
  const html = wrapEmailLayout({
    title: subject,
    badge: 'Factura Disponible',
    bodyHtml: `
      <h1 style="margin:0 0 12px 0;font-size:18px;font-weight:800;color:#2B2D33;">Tu factura ya está disponible</h1>
      <p style="margin:0 0 16px 0;color:#555861;">
        Hola <strong>${safeName}</strong>, registramos la factura emitida correspondiente a tu compra en EducaSuite 360.
      </p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F8F9FA;border:1px solid #E4E6EA;border-radius:12px;padding:14px 16px;font-size:13px;">
        <tr><td style="padding:4px 0;color:#636870;">N° de Factura:</td><td style="padding:4px 0;font-weight:800;font-family:monospace;text-align:right;">${safeNumber}</td></tr>
        <tr><td style="padding:4px 0;color:#636870;">Curso:</td><td style="padding:4px 0;font-weight:700;text-align:right;">${safeCourse}</td></tr>
        <tr><td style="padding:4px 0;color:#636870;">Monto:</td><td style="padding:4px 0;font-weight:700;text-align:right;">${escapeHtml(String(params.amount))} ${escapeHtml(params.currency)}</td></tr>
        <tr><td style="padding:4px 0;color:#636870;">Fecha de emisión:</td><td style="padding:4px 0;font-weight:700;text-align:right;">${safeDate}</td></tr>
      </table>
      ${
        hasHttpLink
          ? `<p style="margin:16px 0 0 0;"><a href="${escapeHtml(params.invoiceUrl!)}" style="display:inline-block;background-color:#F2412C;color:#FFFFFF;text-decoration:none;font-weight:800;font-size:13px;padding:11px 18px;border-radius:10px;">Ver / Descargar Factura</a></p>`
          : `<p style="margin:16px 0 0 0;font-size:13px;color:#555861;">Ingresa a <strong>Mis pagos</strong> en la plataforma para ver y descargar tu factura.</p>`
      }
    `,
  });
  return { subject, html, text };
}
