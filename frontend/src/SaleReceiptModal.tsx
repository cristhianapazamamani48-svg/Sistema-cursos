import React, { useState, useEffect } from 'react';
import {
  X,
  Printer,
  FileDown,
  Receipt,
  CheckCircle2,
  Building2,
  User,
  Calendar,
  BookOpen,
  AlertTriangle,
  GraduationCap,
} from 'lucide-react';
import { api } from './api';
import LoadingSkeleton from './LoadingSkeleton';
import ErrorState from './ErrorState';

export interface SaleReceiptData {
  orderId: number;
  saleNumber: number;
  formattedSaleNumber: string;
  companyName: string;
  platformName: string;
  buyerName: string;
  buyerEmail: string;
  billingName: string | null;
  billingNit: string | null;
  courseTitle: string;
  courseSlug: string | null;
  amount: string;
  currency: string;
  issuedAt: string;
  legalDisclaimer: string;
}

interface SaleReceiptModalProps {
  isOpen: boolean;
  orderId: number | null;
  onClose: () => void;
}

export default function SaleReceiptModal({
  isOpen,
  orderId,
  onClose,
}: SaleReceiptModalProps) {
  const [receipt, setReceipt] = useState<SaleReceiptData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchReceipt = async (id: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api(`/api/orders/${id}/receipt-data`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'No se pudo obtener el recibo de venta');
      }
      setReceipt(data);
    } catch (err: any) {
      setError(err?.message || 'Error al cargar los datos del recibo.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !orderId) {
      setReceipt(null);
      setError(null);
      return;
    }
    fetchReceipt(orderId);
  }, [isOpen, orderId]);

  if (!isOpen) return null;

  const formattedDate = receipt?.issuedAt
    ? new Date(receipt.issuedAt).toLocaleDateString('es-BO', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  const handlePrintPdf = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/75 backdrop-blur-xs flex items-start sm:items-center justify-center p-0 sm:p-6 print:p-0 print:bg-white print:static">
      <style>{`
        @page {
          size: A4 portrait;
          margin: 12mm;
        }
        @media print {
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body * { visibility: hidden; }
          #sale-receipt-printable, #sale-receipt-printable * { visibility: visible; }
          #sale-receipt-printable {
            position: fixed !important;
            inset: 0 !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 10mm !important;
            border: none !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            background: #ffffff !important;
          }
          .no-print { display: none !important; }
        }
      `}</style>

      <div className="relative w-full max-w-3xl min-h-dvh sm:min-h-0 bg-white border-0 sm:border border-[#D1D5DB] rounded-none sm:rounded-3xl shadow-2xl overflow-hidden sm:my-auto print:border-none print:shadow-none print:rounded-none">
        {/* Barra superior de acciones */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 sm:py-4 bg-[#2B2D33] text-white border-b border-[#363940]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#F2412C] flex items-center justify-center shrink-0">
              <Receipt className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-black truncate">
                Recibo Interno de Venta {receipt ? `· ${receipt.formattedSaleNumber}` : ''}
              </h3>
              <p className="text-[11px] text-[#9EA3AC]">
                Documento interno imprimible o descargable en PDF (sin valor fiscal)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {receipt && (
              <button
                type="button"
                onClick={handlePrintPdf}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F2412C] hover:bg-[#D93522] text-white text-xs font-bold shadow-md transition cursor-pointer"
              >
                <FileDown className="w-4 h-4" />
                <span>Descargar PDF / Imprimir</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#363940] hover:bg-[#40444B] text-[#E4E6EA] transition cursor-pointer"
              aria-label="Cerrar recibo"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Contenido */}
        <div className="p-5 sm:p-8 bg-[#F8F9FA] print:p-0 print:bg-white">
          {loading ? (
            <LoadingSkeleton variant="cards" count={2} />
          ) : error ? (
            <ErrorState
              compact
              title="No se pudo generar el recibo"
              message={error}
              onRetry={() => orderId && fetchReceipt(orderId)}
            />
          ) : receipt ? (
            <div
              id="sale-receipt-printable"
              className="bg-white border border-[#D1D5DB] rounded-2xl p-6 sm:p-8 shadow-xs space-y-6 text-[#2B2D33]"
            >
              {/* Encabezado Empresa y Número de Venta */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-[#E4E6EA]">
                <div className="flex items-start gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-[#2B2D33] flex items-center justify-center text-white shrink-0">
                    <GraduationCap className="w-6 h-6 text-[#F2412C]" />
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-xs font-black uppercase tracking-wider text-[#F2412C]">
                      {receipt.platformName}
                    </p>
                    <h2 className="text-lg font-black text-[#2B2D33] flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-[#555861]" />
                      <span>{receipt.companyName}</span>
                    </h2>
                    <p className="text-[11px] text-[#555861]">
                      Comprobante interno de matriculación y pago confirmado
                    </p>
                  </div>
                </div>

                <div className="sm:text-right bg-[#F8F9FA] border border-[#D1D5DB] rounded-2xl px-4 py-3 shrink-0">
                  <span className="text-[10px] font-black uppercase tracking-wider text-[#555861] block">
                    Recibo Interno · N° de Venta
                  </span>
                  <p className="text-xl font-black font-mono text-[#2B2D33] mt-0.5">
                    {receipt.formattedSaleNumber}
                  </p>
                  <p className="text-[11px] text-[#555861] mt-0.5">
                    Orden ref. #{receipt.orderId}
                  </p>
                </div>
              </div>

              {/* Aviso destacado SIN VALOR FISCAL */}
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 flex items-start gap-2.5 text-xs text-amber-950">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-black uppercase tracking-wide text-[11px] text-amber-900">
                    Documento interno — Sin valor fiscal
                  </p>
                  <p className="text-[11px] text-amber-900/90 mt-0.5 leading-relaxed">
                    {receipt.legalDisclaimer}
                  </p>
                </div>
              </div>

              {/* Datos de Comprador y Fecha */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-2xl bg-[#F8F9FA] border border-[#E4E6EA] space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#555861]">
                    <User className="w-3.5 h-3.5 text-[#F2412C]" />
                    <span>Comprador / Estudiante</span>
                  </div>
                  <p className="text-sm font-black text-[#2B2D33]">{receipt.buyerName}</p>
                  <p className="text-[#555861]">{receipt.buyerEmail}</p>
                  {(receipt.billingName || receipt.billingNit) && (
                    <div className="pt-2 mt-2 border-t border-[#E4E6EA] space-y-0.5 text-[11px]">
                      {receipt.billingName && (
                        <p>
                          <strong>Razón Social:</strong> {receipt.billingName}
                        </p>
                      )}
                      {receipt.billingNit && (
                        <p>
                          <strong>NIT / CI:</strong> <span className="font-mono">{receipt.billingNit}</span>
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div className="p-4 rounded-2xl bg-[#F8F9FA] border border-[#E4E6EA] space-y-2">
                  <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-[#555861]">
                    <Calendar className="w-3.5 h-3.5 text-[#F2412C]" />
                    <span>Fecha y Estado de Pago</span>
                  </div>
                  <p className="text-sm font-bold text-[#2B2D33]">{formattedDate}</p>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-200">
                    <CheckCircle2 className="w-3 h-3" />
                    Pago Confirmado
                  </span>
                </div>
              </div>

              {/* Detalle de Venta */}
              <div className="border border-[#D1D5DB] rounded-2xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#2B2D33] text-white text-[10px] uppercase tracking-wider font-black">
                    <tr>
                      <th className="py-3 px-4">Concepto / Curso</th>
                      <th className="py-3 px-4 text-right">Importe</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E6EA]">
                    <tr>
                      <td className="py-4 px-4">
                        <div className="flex items-start gap-2.5">
                          <BookOpen className="w-4 h-4 text-[#F2412C] shrink-0 mt-0.5" />
                          <div>
                            <p className="font-black text-[#2B2D33] text-sm">{receipt.courseTitle}</p>
                            <p className="text-[11px] text-[#555861]">
                              Acceso completo al curso virtual y certificación interna
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-4 text-right font-black text-sm text-[#2B2D33] whitespace-nowrap">
                        {Number(receipt.amount).toLocaleString('es-BO', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}{' '}
                        {receipt.currency}
                      </td>
                    </tr>
                  </tbody>
                  <tfoot className="bg-[#F8F9FA] border-t border-[#D1D5DB]">
                    <tr>
                      <td className="py-3.5 px-4 font-black text-xs uppercase tracking-wider text-[#555861]">
                        Total Pagado
                      </td>
                      <td className="py-3.5 px-4 text-right font-black text-lg text-[#F2412C] whitespace-nowrap">
                        {Number(receipt.amount).toLocaleString('es-BO', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}{' '}
                        {receipt.currency}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Pie del recibo */}
              <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-[#555861] border-t border-[#E4E6EA]">
                <span>Emitido por {receipt.companyName} · {receipt.platformName}</span>
                <span className="font-mono font-bold text-[#2B2D33]">
                  {receipt.formattedSaleNumber} · Sin valor fiscal
                </span>
              </div>
            </div>
          ) : null}
        </div>

        {/* Pie modal para impresión rápida */}
        {receipt && (
          <div className="no-print px-5 py-3.5 bg-white border-t border-[#E4E6EA] flex items-center justify-between gap-3">
            <p className="text-[11px] text-[#555861]">
              Sugerencia: en el diálogo de impresión puedes elegir <strong>Guardar como PDF</strong>.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-[#F4F5F7] hover:bg-[#E4E6EA] text-[#2B2D33] text-xs font-bold transition cursor-pointer"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={handlePrintPdf}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2B2D33] hover:bg-[#1E2024] text-white text-xs font-bold transition cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Imprimir / PDF</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
