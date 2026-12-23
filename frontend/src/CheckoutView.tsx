import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  Building2,
  Clock,
  Copy,
  Check,
  CreditCard,
  FileText,
  Upload,
  UserCheck,
  QrCode,
  CheckCircle2,
  Loader2,
  X,
  Link as LinkIcon,
  ShieldCheck,
  BookOpen,
} from 'lucide-react';
import { api } from './api';
import LoadingSkeleton from './LoadingSkeleton';
import ErrorState from './ErrorState';

export interface CheckoutCourse {
  id: number;
  title: string;
  slug: string;
  description?: string | null;
  thumbnailUrl?: string | null;
  price: string;
  currency: string;
  instructorName?: string | null;
}

export interface CheckoutExistingOrder {
  id: number;
  courseId: number;
  amount: string;
  currency: string;
  status: string;
  receiptUrl?: string | null;
  billingNit?: string | null;
  billingName?: string | null;
}

interface PaymentSettings {
  id: number;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  accountType: string;
  qrImageUrl: string | null;
  paymentDeadlineHours: number;
  instructions: string;
}

interface CheckoutViewProps {
  course: CheckoutCourse;
  existingOrder?: CheckoutExistingOrder | null;
  currentUser: {
    id: number;
    email: string;
    fullName: string;
    role: string;
  };
  onBack: () => void;
  onSuccessToOrders: () => void;
  onBackToCatalog: () => void;
  showToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

function compressImageToDataUrl(file: File, maxDim = 1400, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado'));
    reader.onload = () => {
      const rawUrl = reader.result as string;
      const img = new Image();
      img.onerror = () => resolve(rawUrl);
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.round(img.width * scale);
        const height = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const mime = file.type === 'image/png' && file.size < 350_000 ? 'image/png' : 'image/jpeg';
        resolve(canvas.toDataURL(mime, quality));
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

function readPdfToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > 2_500_000) {
      reject(new Error('El PDF supera el límite permitido de 2.5 MB'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo PDF'));
    reader.onload = () => resolve(reader.result as string);
    reader.readAsDataURL(file);
  });
}

export default function CheckoutView({
  course,
  existingOrder = null,
  currentUser,
  onBack,
  onSuccessToOrders,
  onBackToCatalog,
  showToast,
}: CheckoutViewProps) {
  const [settings, setSettings] = useState<PaymentSettings | null>(null);
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const [billingNit, setBillingNit] = useState(existingOrder?.billingNit || '');
  const [billingName, setBillingName] = useState(existingOrder?.billingName || '');
  const [receiptUrl, setReceiptUrl] = useState(existingOrder?.receiptUrl || '');
  const [receiptFileName, setReceiptFileName] = useState<string | null>(null);
  const [receiptMode, setReceiptMode] = useState<'file' | 'url'>('file');
  const [copiedAccount, setCopiedAccount] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [completedOrderId, setCompletedOrderId] = useState<number | null>(null);
  const [submittedWithReceipt, setSubmittedWithReceipt] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadPaymentSettings = async () => {
    setLoadingSettings(true);
    setSettingsError(null);
    try {
      const res = await api('/api/orders/payment-settings');
      if (!res.ok) throw new Error('No se pudieron obtener las instrucciones de pago.');
      const data = await res.json();
      setSettings(data);
    } catch (err: any) {
      setSettingsError(err?.message || 'Error al cargar los datos bancarios y QR.');
    } finally {
      setLoadingSettings(false);
    }
  };

  useEffect(() => {
    loadPaymentSettings();
  }, []);

  const handleUseMyData = () => {
    const cleanName = currentUser.fullName?.trim() || currentUser.email.split('@')[0];
    setBillingName(cleanName);
    showToast('info', 'Se completó tu nombre en Razón Social. Agrega tu NIT/CI si requieres factura.');
  };

  const handleCopyAccount = async () => {
    if (!settings?.accountNumber) return;
    try {
      await navigator.clipboard.writeText(settings.accountNumber);
      setCopiedAccount(true);
      showToast('success', 'Número de cuenta copiado');
      setTimeout(() => setCopiedAccount(false), 2000);
    } catch {
      showToast('info', `Cuenta: ${settings.accountNumber}`);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      if (file.type === 'application/pdf') {
        const dataUrl = await readPdfToDataUrl(file);
        setReceiptUrl(dataUrl);
        setReceiptFileName(file.name);
      } else if (file.type.startsWith('image/')) {
        const dataUrl = await compressImageToDataUrl(file);
        setReceiptUrl(dataUrl);
        setReceiptFileName(file.name);
      } else {
        showToast('error', 'Formato no compatible. Sube una imagen (PNG/JPG/WEBP) o un PDF.');
      }
    } catch (err: any) {
      showToast('error', err?.message || 'Error al procesar el comprobante');
    }
  };

  const handleSubmitCheckout = async (requireReceipt: boolean) => {
    const cleanReceipt = receiptUrl.trim();
    if (requireReceipt && !cleanReceipt) {
      showToast('error', 'Adjunta tu comprobante o pega el enlace antes de enviarlo.');
      return;
    }

    setSubmitting(true);
    try {
      if (existingOrder?.id) {
        if (!cleanReceipt) {
          showToast('error', 'Debes adjuntar el comprobante para actualizar la orden.');
          setSubmitting(false);
          return;
        }
        const res = await api(`/api/orders/${existingOrder.id}/receipt`, {
          method: 'PATCH',
          body: JSON.stringify({
            receiptUrl: cleanReceipt,
            billingNit: billingNit.trim(),
            billingName: billingName.trim(),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'No se pudo enviar el comprobante');
        setCompletedOrderId(existingOrder.id);
        setSubmittedWithReceipt(true);
        showToast('success', '¡Comprobante enviado! Notificamos al administrador para validar tu pago.');
      } else {
        const res = await api('/api/orders', {
          method: 'POST',
          body: JSON.stringify({
            courseId: course.id,
            billingNit: billingNit.trim() || undefined,
            billingName: billingName.trim() || undefined,
            receiptUrl: cleanReceipt || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'No se pudo registrar la orden de pago');
        const createdOrderId = Number(data.id || data.order?.id);
        setCompletedOrderId(createdOrderId);
        setSubmittedWithReceipt(Boolean(cleanReceipt));
        showToast(
          'success',
          cleanReceipt
            ? `¡Orden #${createdOrderId} registrada con comprobante! Notificamos al administrador.`
            : `Orden #${createdOrderId} reservada. Tienes ${settings?.paymentDeadlineHours ?? 48} h para subir tu comprobante.`
        );
      }
    } catch (err: any) {
      showToast('error', err?.message || 'Error al procesar el checkout');
    } finally {
      setSubmitting(false);
    }
  };

  if (completedOrderId) {
    return (
      <div className="max-w-2xl mx-auto py-8 animate-fade-in">
        <div className="bg-white border border-[#D1D5DB] rounded-3xl p-8 text-center shadow-sm space-y-6">
          <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9" />
          </div>

          <div className="space-y-2">
            <span className="inline-block px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800">
              Orden #{completedOrderId}
            </span>
            <h1 className="text-2xl font-black text-[#2B2D33]">
              {submittedWithReceipt
                ? '¡Comprobante recibido correctamente!'
                : '¡Orden de pago generada!'}
            </h1>
            <p className="text-xs text-[#555861] max-w-md mx-auto leading-relaxed">
              {submittedWithReceipt
                ? `Notificamos al equipo administrativo sobre tu pago de ${course.price} ${course.currency} para "${course.title}". Apenas sea verificado se activará tu acceso al aula.`
                : `Tu orden para "${course.title}" quedó pendiente. Recuerda subir tu comprobante desde "Mis Pagos" dentro del plazo indicado (${settings?.paymentDeadlineHours ?? 48} horas).`}
            </p>
          </div>

          {(billingNit.trim() || billingName.trim()) && (
            <div className="bg-[#F8F9FA] border border-[#E4E6EA] rounded-2xl p-4 text-left max-w-md mx-auto space-y-1 text-xs">
              <p className="text-[10px] font-black uppercase tracking-wider text-[#555861]">
                Datos de facturación registrados
              </p>
              <p className="text-[#2B2D33]">
                <strong>Razón Social:</strong> {billingName.trim() || '—'}
              </p>
              <p className="text-[#2B2D33]">
                <strong>NIT / CI:</strong> {billingNit.trim() || '—'}
              </p>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onSuccessToOrders}
              className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#F2412C] hover:bg-[#D93522] text-white text-xs font-bold shadow-md shadow-[#F2412C]/20 transition cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <CreditCard className="w-4 h-4" />
              <span>Ir a Mis Pagos</span>
            </button>
            <button
              type="button"
              onClick={onBackToCatalog}
              className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#F4F5F7] hover:bg-[#E4E6EA] text-[#2B2D33] text-xs font-bold border border-[#D1D5DB] transition cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <BookOpen className="w-4 h-4" />
              <span>Seguir explorando cursos</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const isPdfReceipt = receiptUrl.startsWith('data:application/pdf') || /\.pdf(\?|$)/i.test(receiptUrl);
  const isImageReceipt =
    receiptUrl.startsWith('data:image/') || /\.(png|jpe?g|webp|gif)(\?|$)/i.test(receiptUrl);

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-fade-in">
      {/* Cabecera */}
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-bold text-[#555861] hover:text-[#F2412C] transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Volver</span>
        </button>

        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
          <ShieldCheck className="w-3.5 h-3.5" />
          Checkout seguro
        </span>
      </div>

      <div>
        <h1 className="text-2xl font-black text-[#2B2D33]">
          {existingOrder ? `Completar Pago — Orden #${existingOrder.id}` : 'Finalizar Compra e Inscripción'}
        </h1>
        <p className="text-xs text-[#555861] mt-0.5">
          Revisa el resumen, realiza el pago siguiendo las instrucciones y adjunta tu comprobante.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* COLUMNA IZQUIERDA (7 cols): Instrucciones de pago + Facturación + Comprobante */}
        <div className="lg:col-span-7 space-y-6">
          {/* 1. Instrucciones de pago (cuenta / QR / plazo) */}
          <div className="bg-white border border-[#D1D5DB] rounded-3xl p-6 shadow-xs space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#F2412C]/10 text-[#F2412C] flex items-center justify-center">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-black text-[#2B2D33]">Instrucciones de Pago</h2>
                  <p className="text-[11px] text-[#555861]">Transferencia bancaria o pago mediante QR</p>
                </div>
              </div>

              {settings && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold shrink-0">
                  <Clock className="w-3.5 h-3.5" />
                  Plazo: {settings.paymentDeadlineHours} h
                </span>
              )}
            </div>

            {loadingSettings ? (
              <LoadingSkeleton variant="cards" count={1} />
            ) : settingsError ? (
              <ErrorState
                compact
                title="No se pudieron cargar las instrucciones"
                message={settingsError}
                onRetry={loadPaymentSettings}
              />
            ) : settings ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#F8F9FA] border border-[#E4E6EA] rounded-2xl p-4 text-xs">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#555861] block">
                      Banco / Entidad
                    </span>
                    <p className="font-bold text-[#2B2D33] mt-0.5">{settings.bankName}</p>
                  </div>
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#555861] block">
                      Tipo de Cuenta
                    </span>
                    <p className="font-bold text-[#2B2D33] mt-0.5">{settings.accountType}</p>
                  </div>
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#555861] block">
                      Titular
                    </span>
                    <p className="font-bold text-[#2B2D33] mt-0.5">{settings.accountHolder}</p>
                  </div>
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#555861] block">
                      Número de Cuenta
                    </span>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="font-mono font-black text-[#2B2D33]">{settings.accountNumber}</span>
                      <button
                        type="button"
                        onClick={handleCopyAccount}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-[#D1D5DB] hover:bg-[#E4E6EA] text-[10px] font-bold text-[#2B2D33] transition cursor-pointer"
                      >
                        {copiedAccount ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                        <span>{copiedAccount ? 'Copiado' : 'Copiar'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {settings.qrImageUrl && (
                  <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-2xl bg-[#FAFAFB] border border-[#E4E6EA]">
                    <div className="w-36 h-36 rounded-2xl bg-white border border-[#D1D5DB] p-2 flex items-center justify-center shrink-0 overflow-hidden shadow-xs">
                      <img
                        src={settings.qrImageUrl}
                        alt="Código QR de pago"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="space-y-1 text-center sm:text-left">
                      <div className="inline-flex items-center gap-1.5 text-xs font-black text-[#2B2D33]">
                        <QrCode className="w-4 h-4 text-[#F2412C]" />
                        <span>Paga escaneando el QR</span>
                      </div>
                      <p className="text-xs text-[#555861] leading-relaxed">
                        Escanea el código desde tu aplicación bancaria por el monto exacto de{' '}
                        <strong className="text-[#2B2D33]">
                          {existingOrder?.amount || course.price} {existingOrder?.currency || course.currency}
                        </strong>{' '}
                        y adjunta la captura abajo.
                      </p>
                    </div>
                  </div>
                )}

                <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 text-xs text-amber-950 leading-relaxed">
                  <strong className="font-black">Indicaciones:</strong> {settings.instructions}
                </div>
              </div>
            ) : null}
          </div>

          {/* 2. Datos de facturación (opcionales, con "Usar mis datos") */}
          <div className="bg-white border border-[#D1D5DB] rounded-3xl p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#2B2D33]/10 text-[#2B2D33] flex items-center justify-center">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-black text-[#2B2D33]">Datos de Facturación (Opcional)</h2>
                  <p className="text-[11px] text-[#555861]">
                    Si necesitas factura o recibo nominal, completa tu NIT/CI y razón social
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleUseMyData}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F4F5F7] hover:bg-[#E4E6EA] border border-[#D1D5DB] text-xs font-bold text-[#2B2D33] transition cursor-pointer self-start sm:self-auto"
              >
                <UserCheck className="w-3.5 h-3.5 text-[#F2412C]" />
                <span>Usar mis datos</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-bold text-[#2B2D33] mb-1.5">
                  NIT / Cédula de Identidad <span className="text-[#9EA3AC] font-normal">(opcional)</span>
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={billingNit}
                  onChange={(e) => setBillingNit(e.target.value)}
                  placeholder="Ej. 12345678 o 0"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] border border-[#D1D5DB] text-[#2B2D33] focus:outline-none focus:ring-2 focus:ring-[#F2412C] focus:bg-white transition"
                />
              </div>

              <div>
                <label className="block font-bold text-[#2B2D33] mb-1.5">
                  Razón Social / Nombre <span className="text-[#9EA3AC] font-normal">(opcional)</span>
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={billingName}
                  onChange={(e) => setBillingName(e.target.value)}
                  placeholder="Ej. Juan Pérez o Empresa S.R.L."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] border border-[#D1D5DB] text-[#2B2D33] focus:outline-none focus:ring-2 focus:ring-[#F2412C] focus:bg-white transition"
                />
              </div>
            </div>
          </div>

          {/* 3. Subida de comprobante */}
          <div className="bg-white border border-[#D1D5DB] rounded-3xl p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-black text-[#2B2D33]">Comprobante de Pago</h2>
                  <p className="text-[11px] text-[#555861]">
                    Sube la captura de transferencia/QR (imagen o PDF) para verificación
                  </p>
                </div>
              </div>

              <div className="inline-flex rounded-xl bg-[#F4F5F7] p-1 border border-[#E4E6EA] self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setReceiptMode('file')}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    receiptMode === 'file' ? 'bg-white text-[#2B2D33] shadow-xs' : 'text-[#555861]'
                  }`}
                >
                  Subir archivo
                </button>
                <button
                  type="button"
                  onClick={() => setReceiptMode('url')}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    receiptMode === 'url' ? 'bg-white text-[#2B2D33] shadow-xs' : 'text-[#555861]'
                  }`}
                >
                  Pegar enlace
                </button>
              </div>
            </div>

            {receiptMode === 'file' ? (
              <div className="space-y-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,application/pdf"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-6 px-4 rounded-2xl border-2 border-dashed border-[#D1D5DB] hover:border-[#F2412C] bg-[#F8F9FA] hover:bg-[#F2412C]/[0.03] transition flex flex-col items-center justify-center gap-2 text-center cursor-pointer"
                >
                  <Upload className="w-6 h-6 text-[#F2412C]" />
                  <span className="text-xs font-bold text-[#2B2D33]">
                    {receiptFileName
                      ? `Archivo cargado: ${receiptFileName} (clic para cambiar)`
                      : 'Haz clic aquí para seleccionar imagen o PDF del comprobante'}
                  </span>
                  <span className="text-[11px] text-[#555861]">
                    Formatos aceptados: JPG, PNG, WEBP o PDF (máx. 2.5 MB)
                  </span>
                </button>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-bold text-[#2B2D33] mb-1.5">
                  Enlace del comprobante (URL)
                </label>
                <div className="relative">
                  <LinkIcon className="w-4 h-4 text-[#9EA3AC] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="url"
                    value={receiptUrl.startsWith('data:') ? '' : receiptUrl}
                    onChange={(e) => {
                      setReceiptUrl(e.target.value);
                      setReceiptFileName(null);
                    }}
                    placeholder="https://..."
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#F8F9FA] border border-[#D1D5DB] text-xs text-[#2B2D33] focus:outline-none focus:ring-2 focus:ring-[#F2412C] focus:bg-white transition"
                  />
                </div>
              </div>
            )}

            {receiptUrl && (
              <div className="p-3.5 rounded-2xl bg-[#F8F9FA] border border-[#E4E6EA] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-emerald-700 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Comprobante listo para enviar
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setReceiptUrl('');
                      setReceiptFileName(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Quitar
                  </button>
                </div>

                {isImageReceipt && (
                  <div className="bg-white rounded-xl border border-[#D1D5DB] p-2 flex justify-center">
                    <img
                      src={receiptUrl}
                      alt="Vista previa del comprobante"
                      className="max-h-56 rounded-lg object-contain"
                    />
                  </div>
                )}

                {isPdfReceipt && (
                  <div className="p-3 rounded-xl bg-white border border-[#D1D5DB] flex items-center gap-2 text-xs font-semibold text-[#2B2D33]">
                    <FileText className="w-4 h-4 text-[#F2412C]" />
                    <span>{receiptFileName || 'Comprobante en PDF adjunto'}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* COLUMNA DERECHA (5 cols): Resumen de compra y acciones */}
        <div className="lg:col-span-5 lg:sticky lg:top-20">
          <div className="bg-white border border-[#D1D5DB] rounded-3xl p-6 shadow-sm space-y-5">
            <h2 className="text-sm font-black uppercase tracking-wider text-[#555861]">
              Resumen del Pedido
            </h2>

            <div className="flex items-start gap-3.5 pb-4 border-b border-[#E4E6EA]">
              {course.thumbnailUrl ? (
                <img
                  src={course.thumbnailUrl}
                  alt={course.title}
                  className="w-20 h-16 rounded-2xl object-cover border border-[#D1D5DB] shrink-0"
                />
              ) : (
                <div className="w-20 h-16 rounded-2xl bg-[#2B2D33] flex items-center justify-center text-white shrink-0">
                  <BookOpen className="w-6 h-6 text-[#F2412C]" />
                </div>
              )}

              <div className="min-w-0">
                <h3 className="text-sm font-black text-[#2B2D33] line-clamp-2">{course.title}</h3>
                {course.instructorName && (
                  <p className="text-[11px] text-[#555861] mt-0.5">Docente: {course.instructorName}</p>
                )}
                {existingOrder && (
                  <span className="inline-block mt-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-black">
                    Orden #{existingOrder.id} pendiente
                  </span>
                )}
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between text-[#555861]">
                <span>Acceso completo al curso</span>
                <span className="font-bold text-[#2B2D33]">
                  {existingOrder?.amount || course.price} {existingOrder?.currency || course.currency}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#555861]">
                <span>Certificado digital verificable</span>
                <span className="font-bold text-emerald-700">Incluido</span>
              </div>
              <div className="pt-3 border-t border-[#E4E6EA] flex items-center justify-between">
                <span className="text-sm font-black text-[#2B2D33]">Total a pagar</span>
                <span className="text-2xl font-black text-[#F2412C]">
                  {existingOrder?.amount || course.price} {existingOrder?.currency || course.currency}
                </span>
              </div>
            </div>

            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                disabled={submitting || !receiptUrl.trim()}
                onClick={() => handleSubmitCheckout(true)}
                className="w-full py-3.5 px-4 rounded-2xl bg-[#F2412C] hover:bg-[#D93522] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-black shadow-lg shadow-[#F2412C]/25 transition cursor-pointer flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Enviando comprobante...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Enviar Comprobante y Registrar Pago</span>
                  </>
                )}
              </button>

              {!existingOrder && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSubmitCheckout(false)}
                  className="w-full py-2.5 px-4 rounded-2xl bg-[#F4F5F7] hover:bg-[#E4E6EA] text-[#2B2D33] text-xs font-bold border border-[#D1D5DB] transition cursor-pointer disabled:opacity-50"
                >
                  Generar orden y subir comprobante después
                </button>
              )}
            </div>

            <p className="text-[11px] text-[#555861] text-center leading-relaxed">
              Al enviar tu comprobante notificaremos de inmediato al administrador para habilitar tu inscripción.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
