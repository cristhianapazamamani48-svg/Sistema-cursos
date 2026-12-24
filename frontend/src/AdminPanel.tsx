import { useState, useEffect, useMemo } from 'react';
import {
  CreditCard,
  Video,
  ExternalLink,
  Eye,
  Check,
  X,
  RefreshCw,
  LayoutDashboard,
  Users,
  TrendingUp,
  ArrowRight,
  Filter,
  AlertCircle,
  User,
  UserPlus,
  BookOpen,
  FileText,
  QrCode,
  Save,
  Upload,
  FileSpreadsheet,
  Download,
  Calendar,
  Receipt,
  RotateCcw,
} from 'lucide-react';
import { api } from './api';
import LoadingSkeleton from './LoadingSkeleton';
import EmptyState from './EmptyState';
import ErrorState from './ErrorState';
import SaleReceiptModal from './SaleReceiptModal';

/* ------------------------------------------------------------------ */
/* Interfaces                                                           */
/* ------------------------------------------------------------------ */

interface AdminSummary {
  pendingPaymentsCount: number;
  pendingVideosCount: number;
  enrolledStudentsCount: number;
  totalUsersCount: number;
  monthlyRevenueBob: number;
}

interface StudentEnrollment {
  enrollmentId: number;
  enrolledAt: string;
  status: string;
  studentId: number;
  studentName: string;
  studentEmail: string;
  courseId: number;
  courseTitle: string;
  courseSlug: string;
}

/** snake_case porque viene directo del SQL JOIN en el backend */
interface Order {
  id: number;
  user_id: number;
  course_id: number;
  amount: string;
  currency: string;
  status: 'pending' | 'paid' | 'failed' | 'refunded' | 'expired';
  receipt_url?: string | null;
  billing_nit?: string | null;
  billing_name?: string | null;
  sale_number?: number | null;
  confirmed_by?: number | null;
  confirmed_at?: string | null;
  created_at: string;
  refund_reason?: string | null;
  refunded_at?: string | null;
  student_name?: string | null;
  student_email?: string | null;
  course_title?: string | null;
  course_slug?: string | null;
}

interface VideoItem {
  id: number;
  title: string;
  provider: 'youtube' | 'cloudflare' | 'vimeo';
  providerRef: string;
  durationSeconds: number | null;
  uploadedBy: number;
  status: 'pending' | 'approved' | 'rejected';
  rejectionReason?: string | null;
  reviewedBy?: number | null;
  reviewedAt?: string | null;
  createdAt: string;
}

interface PlatformUser {
  id: number;
  email: string;
  fullName: string;
  role: string;
  isActive: boolean;
  createdAt: string;
}

interface PlatformCourse {
  id: number;
  title: string;
  slug: string;
  category: string;
  price: string;
  currency: string;
  status: string;
  minWatchPercentage: number;
  createdAt: string;
}

interface SalesBookItem {
  id: number;
  saleNumber: number | null;
  formattedSaleNumber: string;
  saleDate: string;
  userId: number;
  studentName: string;
  studentEmail: string;
  billingNit: string;
  billingName: string;
  courseId: number;
  courseTitle: string;
  amount: number;
  currency: string;
  status: 'pending' | 'paid' | 'failed' | 'refunded' | 'expired';
  invoice?: {
    id: number;
    invoiceNumber: string;
    issuedAt: string;
    status: 'emitida' | 'anulada';
    fileUrl: string;
    needsReview: boolean;
    voidReason: string | null;
  } | null;
}

interface SalesBookResponse {
  items: SalesBookItem[];
  totals: {
    totalCount: number;
    paidCount: number;
    totalAmountBob: number;
    totalAmountUsd: number;
    totalAmountAll: number;
    totalsByCurrency: Record<string, number>;
  };
  courses: { id: number; title: string }[];
}

interface AdminPanelProps {
  onClose?: () => void;
  csrfToken?: string;
  initialTab?: 'summary' | 'orders' | 'sales-book' | 'videos' | 'users' | 'courses' | 'payment-settings';
}

/* ------------------------------------------------------------------ */
/* Componente principal                                                 */
/* ------------------------------------------------------------------ */

export default function AdminPanel({ onClose, initialTab }: AdminPanelProps) {
  const [activeTab, setActiveTab] = useState<'summary' | 'orders' | 'sales-book' | 'videos' | 'users' | 'courses' | 'payment-settings'>(
    initialTab || 'summary'
  );
  const [summary, setSummary] = useState<AdminSummary | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [users, setUsers] = useState<PlatformUser[]>([]);
  const [coursesList, setCoursesList] = useState<PlatformCourse[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  // Filtro de órdenes
  const [orderFilter, setOrderFilter] = useState<'all' | 'pending' | 'paid' | 'failed' | 'refunded'>('all');

  // Modal detalle de orden
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [refundReason, setRefundReason] = useState('');
  const [showRefundForm, setShowRefundForm] = useState(false);
  const [refundingOrder, setRefundingOrder] = useState(false);

  // Modal rechazar video
  const [rejectingVideoId, setRejectingVideoId] = useState<number | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  // Modal aprobar video
  const [approvingVideo, setApprovingVideo] = useState<VideoItem | null>(null);
  const [approvalMinutes, setApprovalMinutes] = useState('10');
  const [approvalSeconds, setApprovalSeconds] = useState('0');

  // Gestión de usuarios
  const [showNewUserModal, setShowNewUserModal] = useState(false);
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<'docente' | 'admin' | 'estudiante'>('docente');
  const [userActionLoading, setUserActionLoading] = useState(false);

  // Configuración de pago (payment_settings)
  const [psBankName, setPsBankName] = useState('Banco Nacional de Bolivia (BNB)');
  const [psAccountNumber, setPsAccountNumber] = useState('');
  const [psAccountHolder, setPsAccountHolder] = useState('');
  const [psAccountType, setPsAccountType] = useState('Caja de Ahorros (BOB)');
  const [psQrImageUrl, setPsQrImageUrl] = useState('');
  const [psDeadlineHours, setPsDeadlineHours] = useState('48');
  const [psInstructions, setPsInstructions] = useState('');
  const [savingPaymentSettings, setSavingPaymentSettings] = useState(false);

  // Libro de Ventas
  const [salesBook, setSalesBook] = useState<SalesBookResponse | null>(null);
  const [salesFrom, setSalesFrom] = useState('');
  const [salesTo, setSalesTo] = useState('');
  const [salesCourseId, setSalesCourseId] = useState('');
  const [salesStatus, setSalesStatus] = useState<'paid' | 'all' | 'refunded' | 'pending' | 'failed'>('paid');
  const [exportingCsv, setExportingCsv] = useState(false);
  const [receiptModalOrderId, setReceiptModalOrderId] = useState<number | null>(null);

  // Registro y anulación de facturas (Libro de Ventas)
  const [invoiceTargetItem, setInvoiceTargetItem] = useState<SalesBookItem | null>(null);
  const [invNumber, setInvNumber] = useState('');
  const [invIssuedAt, setInvIssuedAt] = useState('');
  const [invFileUrl, setInvFileUrl] = useState('');
  const [invFileName, setInvFileName] = useState('');
  const [savingInvoice, setSavingInvoice] = useState(false);

  const [voidTargetItem, setVoidTargetItem] = useState<SalesBookItem | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidingInvoice, setVoidingInvoice] = useState(false);

  const [invoicePreviewUrl, setInvoicePreviewUrl] = useState<{ url: string; title: string } | null>(null);

  // Órdenes filtradas
  const filteredOrders = useMemo(() => {
    if (orderFilter === 'all') return orders;
    return orders.filter((o) => o.status === orderFilter);
  }, [orders, orderFilter]);

  const orderCounts = useMemo(() => ({
    all: orders.length,
    pending: orders.filter((o) => o.status === 'pending').length,
    paid: orders.filter((o) => o.status === 'paid').length,
    failed: orders.filter((o) => o.status === 'failed').length,
    refunded: orders.filter((o) => o.status === 'refunded').length,
  }), [orders]);

  /* ---- Carga de datos --------------------------------------------- */
  useEffect(() => { loadSummary(); }, []);

  const buildSalesQueryParams = () => {
    const params = new URLSearchParams();
    if (salesFrom) params.append('from', salesFrom);
    if (salesTo) params.append('to', salesTo);
    if (salesCourseId) params.append('courseId', salesCourseId);
    if (salesStatus) params.append('status', salesStatus);
    return params.toString();
  };

  const loadSalesBook = async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const qs = buildSalesQueryParams();
      const res = await api(`/api/orders/admin/sales-book${qs ? `?${qs}` : ''}`);
      if (res.ok) {
        setSalesBook(await res.json());
      } else {
        setFetchError('No se pudo cargar el libro de ventas.');
      }
    } catch (err) {
      console.error(err);
      setFetchError('No pudimos conectar con el servidor para obtener el libro de ventas.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'sales-book') {
      loadSalesBook();
    } else if (activeTab !== 'summary') {
      fetchData();
    }
  }, [activeTab]);

  useEffect(() => {
    if (activeTab === 'sales-book') {
      loadSalesBook();
    }
  }, [salesFrom, salesTo, salesCourseId, salesStatus]);

  const loadSummary = async () => {
    setSummaryLoading(true);
    setSummaryError(null);
    try {
      const res = await api('/api/admin/summary');
      if (res.ok) {
        setSummary(await res.json());
      } else {
        setSummaryError('No se pudo cargar el resumen administrativo.');
      }
    } catch (err) {
      console.error(err);
      setSummaryError('Error al conectar con el servidor para obtener el resumen.');
    } finally {
      setSummaryLoading(false);
    }
  };

  const fetchData = async () => {
    setLoading(true);
    setFetchError(null);
    setActionMsg(null);
    try {
      if (activeTab === 'orders') {
        const res = await api('/api/orders/admin/all');
        if (res.ok) setOrders(await res.json());
        else setFetchError('No se pudieron cargar las órdenes de pago.');
      } else if (activeTab === 'videos') {
        const res = await api('/api/videos');
        if (res.ok) setVideos(await res.json());
        else setFetchError('No se pudo cargar la lista de videos.');
      } else if (activeTab === 'users') {
        const res = await api('/api/admin/users');
        if (res.ok) setUsers(await res.json());
        else setFetchError('No se pudo cargar el listado de usuarios.');
      } else if (activeTab === 'courses') {
        const res = await api('/api/courses/admin/all');
        if (res.ok) setCoursesList(await res.json());
        else setFetchError('No se pudo cargar el listado de cursos.');
      } else if (activeTab === 'payment-settings') {
        const res = await api('/api/orders/payment-settings');
        if (res.ok) {
          const data = await res.json();
          setPsBankName(data.bankName || '');
          setPsAccountNumber(data.accountNumber || '');
          setPsAccountHolder(data.accountHolder || '');
          setPsAccountType(data.accountType || '');
          setPsQrImageUrl(data.qrImageUrl || '');
          setPsDeadlineHours(String(data.paymentDeadlineHours ?? 48));
          setPsInstructions(data.instructions || '');
        } else {
          setFetchError('No se pudo cargar la configuración de pago.');
        }
      }
    } catch (err) {
      console.error(err);
      setFetchError('No pudimos conectar con el servidor. Verifica tu conexión e inténtalo de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = () => {
    if (activeTab === 'summary') loadSummary();
    else if (activeTab === 'sales-book') loadSalesBook();
    else fetchData();
  };

  const handleExportSalesCsv = async () => {
    setExportingCsv(true);
    setActionMsg(null);
    try {
      const qs = buildSalesQueryParams();
      const res = await api(`/api/orders/admin/sales-book/csv${qs ? `?${qs}` : ''}`);
      if (!res.ok) throw new Error('No se pudo exportar el libro de ventas en CSV');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      const today = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `libro-ventas-${today}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      setActionMsg({ type: 'success', text: 'Libro de ventas exportado correctamente en CSV.' });
    } catch (err: any) {
      setActionMsg({ type: 'error', text: err?.message || 'Error al exportar CSV' });
    } finally {
      setExportingCsv(false);
    }
  };

  /* ---- Acciones órdenes ------------------------------------------- */
  const handleConfirmOrder = async (orderId: number) => {
    try {
      const res = await api(`/api/orders/${orderId}/confirm-manual`, {
        method: 'POST',
        body: JSON.stringify({ notes: 'Pago validado por administrador desde el panel de control' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Error al confirmar pago');
      setActionMsg({ type: 'success', text: `¡Orden #${orderId} aprobada e inscripción activada!` });
      setSelectedOrder(null);
      fetchData();
      loadSummary();
    } catch (err: any) {
      setActionMsg({ type: 'error', text: err.message });
    }
  };

  const handleRejectOrder = async () => {
    if (!selectedOrder || rejectReason.trim().length < 5) return;
    try {
      const res = await api(`/api/orders/${selectedOrder.id}/reject`, {
        method: 'PATCH',
        body: JSON.stringify({ reason: rejectReason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Error al rechazar la orden');
      setActionMsg({ type: 'success', text: `Orden #${selectedOrder.id} rechazada correctamente.` });
      setSelectedOrder(null);
      setRejectReason('');
      setShowRejectForm(false);
      fetchData();
      loadSummary();
    } catch (err: any) {
      setActionMsg({ type: 'error', text: err.message });
    }
  };

  const handleRefundOrder = async () => {
    if (!selectedOrder || refundReason.trim().length < 5 || refundingOrder) return;
    setRefundingOrder(true);
    try {
      const res = await api(`/api/orders/${selectedOrder.id}/refund`, {
        method: 'POST',
        body: JSON.stringify({ reason: refundReason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Error al procesar el reembolso');
      setActionMsg({
        type: 'success',
        text: `Orden #${selectedOrder.id} reembolsada. Acceso retirado y estudiante notificado.`,
      });
      setSelectedOrder(null);
      setRefundReason('');
      setShowRefundForm(false);
      fetchData();
      loadSummary();
      if (salesBook) loadSalesBook();
    } catch (err: any) {
      setActionMsg({ type: 'error', text: err.message });
    } finally {
      setRefundingOrder(false);
    }
  };

  /* ---- Acciones facturas (Libro de Ventas) ------------------------ */
  const openRegisterInvoiceModal = (item: SalesBookItem) => {
    setInvoiceTargetItem(item);
    setInvNumber(item.invoice?.status === 'anulada' ? '' : (item.invoice?.invoiceNumber || ''));
    const today = new Date().toISOString().slice(0, 10);
    setInvIssuedAt(today);
    setInvFileUrl('');
    setInvFileName('');
  };

  const handleInvoiceFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type === 'application/pdf') {
      if (file.size > 2.5 * 1024 * 1024) {
        setActionMsg({ type: 'error', text: 'El PDF de la factura no puede superar los 2.5 MB.' });
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setInvFileUrl(reader.result);
          setInvFileName(file.name);
        }
      };
      reader.readAsDataURL(file);
      return;
    }

    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 1400;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setInvFileUrl(canvas.toDataURL('image/jpeg', 0.85));
          setInvFileName(file.name);
        };
        if (typeof reader.result === 'string') img.src = reader.result;
      };
      reader.readAsDataURL(file);
      return;
    }

    setActionMsg({ type: 'error', text: 'Formato no válido. Sube un archivo PDF o imagen.' });
  };

  const handleRegisterInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoiceTargetItem || savingInvoice) return;
    if (!invNumber.trim() || !invFileUrl.trim()) {
      setActionMsg({ type: 'error', text: 'Ingresa el número de factura y adjunta el PDF o enlace.' });
      return;
    }
    setSavingInvoice(true);
    try {
      const res = await api(`/api/orders/${invoiceTargetItem.id}/invoice`, {
        method: 'POST',
        body: JSON.stringify({
          invoiceNumber: invNumber.trim(),
          issuedAt: invIssuedAt ? new Date(`${invIssuedAt}T12:00:00`).toISOString() : undefined,
          fileUrl: invFileUrl.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'No se pudo registrar la factura');
      setActionMsg({
        type: 'success',
        text: `Factura ${invNumber.trim()} registrada y notificada al estudiante.`,
      });
      setInvoiceTargetItem(null);
      loadSalesBook();
    } catch (err: any) {
      setActionMsg({ type: 'error', text: err.message });
    } finally {
      setSavingInvoice(false);
    }
  };

  const openVoidInvoiceModal = (item: SalesBookItem) => {
    setVoidTargetItem(item);
    setVoidReason('');
  };

  const handleVoidInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!voidTargetItem || voidReason.trim().length < 5 || voidingInvoice) return;
    setVoidingInvoice(true);
    try {
      const res = await api(`/api/orders/${voidTargetItem.id}/invoice/void`, {
        method: 'PATCH',
        body: JSON.stringify({ reason: voidReason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'No se pudo anular la factura');
      setActionMsg({
        type: 'success',
        text: `Factura ${voidTargetItem.invoice?.invoiceNumber || ''} anulada y registrada en bitácora.`,
      });
      setVoidTargetItem(null);
      setVoidReason('');
      loadSalesBook();
    } catch (err: any) {
      setActionMsg({ type: 'error', text: err.message });
    } finally {
      setVoidingInvoice(false);
    }
  };

  /* ---- Acciones videos -------------------------------------------- */
  const handleStartApproveVideo = (video: VideoItem) => {
    setApprovingVideo(video);
    const defaultMins = Math.max(1, Math.floor((video.durationSeconds || 600) / 60));
    const defaultSecs = (video.durationSeconds || 0) % 60;
    setApprovalMinutes(defaultMins.toString());
    setApprovalSeconds(defaultSecs.toString());
  };

  const handleConfirmApproveVideo = async () => {
    if (!approvingVideo) return;
    const mins = parseInt(approvalMinutes) || 0;
    const secs = parseInt(approvalSeconds) || 0;
    const totalDuration = mins * 60 + secs;
    if (totalDuration <= 0) {
      setActionMsg({ type: 'error', text: 'La duración del video debe ser mayor a 0 segundos' });
      return;
    }
    try {
      const res = await api(`/api/videos/${approvingVideo.id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'approved', durationSeconds: totalDuration }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Error al aprobar video');
      setActionMsg({ type: 'success', text: `¡Video #${approvingVideo.id} aprobado con duración ${mins}m ${secs}s!` });
      setApprovingVideo(null);
      fetchData();
      loadSummary();
    } catch (err: any) {
      setActionMsg({ type: 'error', text: err.message });
    }
  };

  const handleRejectVideo = async () => {
    if (!rejectingVideoId || !rejectionReason.trim()) return;
    try {
      const res = await api(`/api/videos/${rejectingVideoId}/review`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'rejected', rejectionReason: rejectionReason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Error al rechazar video');
      setActionMsg({ type: 'success', text: `Video #${rejectingVideoId} rechazado.` });
      setRejectingVideoId(null);
      setRejectionReason('');
      fetchData();
      loadSummary();
    } catch (err: any) {
      setActionMsg({ type: 'error', text: err.message });
    }
  };

  /* ---- Acciones usuarios ------------------------------------------ */
  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserEmail.trim() || !newUserName.trim() || !newUserPassword) return;
    setUserActionLoading(true);
    try {
      const res = await api('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          email: newUserEmail.trim(),
          fullName: newUserName.trim(),
          password: newUserPassword,
          role: newUserRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Error al crear usuario');
      setActionMsg({ type: 'success', text: `Usuario ${data.fullName} (${data.role}) creado exitosamente.` });
      setShowNewUserModal(false);
      setNewUserEmail('');
      setNewUserName('');
      setNewUserPassword('');
      setNewUserRole('docente');
      fetchData();
    } catch (err: any) {
      setActionMsg({ type: 'error', text: err.message });
    } finally {
      setUserActionLoading(false);
    }
  };

  const handleUpdateUserRole = async (userId: number, newRole: string) => {
    try {
      const res = await api(`/api/admin/users/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role: newRole }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Error al cambiar rol');
      setActionMsg({ type: 'success', text: `Rol actualizado a ${newRole}.` });
      fetchData();
    } catch (err: any) {
      setActionMsg({ type: 'error', text: err.message });
    }
  };

  const handleToggleUserStatus = async (userId: number, currentStatus: boolean) => {
    try {
      const res = await api(`/api/admin/users/${userId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !currentStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Error al cambiar estado');
      setActionMsg({
        type: 'success',
        text: `Cuenta ${!currentStatus ? 'activada' : 'desactivada'} correctamente.`,
      });
      fetchData();
    } catch (err: any) {
      setActionMsg({ type: 'error', text: err.message });
    }
  };

  const handleToggleCourseStatus = async (courseId: number, currentStatus: string) => {
    const nextStatus = currentStatus === 'published' ? 'draft' : 'published';
    try {
      const res = await api(`/api/courses/${courseId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Error al actualizar estado del curso');
      setActionMsg({
        type: 'success',
        text: `Curso #${courseId} ${nextStatus === 'published' ? 'aprobado y publicado' : 'cambiado a borrador'}.`,
      });
      fetchData();
    } catch (err: any) {
      setActionMsg({ type: 'error', text: err.message });
    }
  };

  const handleQrFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setActionMsg({ type: 'error', text: 'El QR debe ser una imagen (PNG, JPG o WEBP).' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPsQrImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSavePaymentSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPaymentSettings(true);
    setActionMsg(null);
    try {
      const res = await api('/api/orders/payment-settings', {
        method: 'PATCH',
        body: JSON.stringify({
          bankName: psBankName.trim(),
          accountNumber: psAccountNumber.trim(),
          accountHolder: psAccountHolder.trim(),
          accountType: psAccountType.trim(),
          qrImageUrl: psQrImageUrl.trim() || null,
          paymentDeadlineHours: parseInt(psDeadlineHours, 10) || 48,
          instructions: psInstructions.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Error al guardar los datos de pago');
      setActionMsg({
        type: 'success',
        text: 'Datos de pago, QR e instrucciones actualizados correctamente.',
      });
    } catch (err: any) {
      setActionMsg({ type: 'error', text: err.message });
    } finally {
      setSavingPaymentSettings(false);
    }
  };

  /* ------------------------------------------------------------------ */
  /* KPI Cards                                                            */
  /* ------------------------------------------------------------------ */
  const kpiCards = [
    {
      key: 'payments', label: 'Pagos Pendientes',
      value: summary?.pendingPaymentsCount ?? '—', icon: CreditCard,
      tab: 'orders' as const, bg: 'bg-[#F2412C]/10', border: 'border-[#F2412C]/20', iconColor: 'text-[#F2412C]',
    },
    {
      key: 'videos', label: 'Videos por Aprobar',
      value: summary?.pendingVideosCount ?? '—', icon: Video,
      tab: 'videos' as const, bg: 'bg-[#2B2D33]/10', border: 'border-[#2B2D33]/20', iconColor: 'text-[#2B2D33]',
    },
    {
      key: 'students', label: 'Usuarios del Sistema',
      value: summary?.totalUsersCount ?? '—', icon: Users,
      tab: 'users' as const, bg: 'bg-emerald-50', border: 'border-emerald-200', iconColor: 'text-emerald-700',
    },
    {
      key: 'revenue', label: 'Ingresos del Mes',
      value: summary ? `${Number(summary.monthlyRevenueBob).toLocaleString('es-BO', { minimumFractionDigits: 2 })} BOB` : '—',
      icon: TrendingUp, tab: 'orders' as const,
      bg: 'bg-[#F2412C]/5', border: 'border-[#F2412C]/15', iconColor: 'text-[#F2412C]',
    },
  ];

  const tabs = [
    { key: 'summary', label: 'Resumen', icon: LayoutDashboard },
    { key: 'orders', label: 'Pagos', icon: CreditCard },
    { key: 'sales-book', label: 'Libro de Ventas', icon: FileSpreadsheet },
    { key: 'videos', label: 'Videos', icon: Video },
    { key: 'users', label: 'Usuarios', icon: Users },
    { key: 'courses', label: 'Cursos', icon: BookOpen },
    { key: 'payment-settings', label: 'Datos de Pago', icon: QrCode },
  ] as const;

  /* ------------------------------------------------------------------ */
  /* Helpers de UI                                                        */
  /* ------------------------------------------------------------------ */
  const statusLabel = (s: Order['status']) =>
    s === 'pending'
      ? 'Pendiente'
      : s === 'paid'
        ? 'Pagado'
        : s === 'failed'
          ? 'Rechazado'
          : s === 'refunded'
            ? 'Reembolsado'
            : s.toUpperCase();

  const statusClasses = (s: Order['status']) =>
    s === 'paid'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : s === 'pending'
        ? 'bg-amber-50 text-amber-700 border-amber-200'
        : s === 'refunded'
          ? 'bg-purple-50 text-purple-700 border-purple-200'
          : 'bg-rose-50 text-rose-700 border-rose-200';

  const dotClasses = (s: Order['status']) =>
    s === 'paid'
      ? 'bg-emerald-500'
      : s === 'pending'
        ? 'bg-amber-500'
        : s === 'refunded'
          ? 'bg-purple-500'
          : 'bg-rose-500';

  /* ================================================================== */
  /* RENDER                                                               */
  /* ================================================================== */
  return (
    <div className="space-y-6">

      {/* Barra Superior */}
      <div className="bg-white rounded-3xl border border-[#D1D5DB] p-4 sm:p-6 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-extrabold uppercase tracking-wider bg-[#F2412C]/10 text-[#F2412C] border border-[#F2412C]/20 px-2.5 py-0.5 rounded-full">
            Panel Administrativo
          </span>
          <h1 className="text-xl sm:text-2xl font-black text-[#2B2D33] mt-1">EducaSuite 360 — Admin</h1>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 flex-wrap min-w-0">
          <div className="bg-[#E4E6EA] p-1 rounded-2xl flex items-center gap-1 overflow-x-auto max-w-full">
            {tabs.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                onClick={() => setActiveTab(key)}
                className={`min-h-[44px] sm:min-h-0 px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer shrink-0 ${
                  activeTab === key ? 'bg-white text-[#2B2D33] shadow-sm' : 'text-[#636870] hover:text-[#2B2D33]'
                }`}
              >
                <Icon className={`w-4 h-4 ${activeTab === key ? 'text-[#F2412C]' : ''}`} />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <button
            onClick={handleRefresh}
            title="Refrescar datos"
            className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-2.5 bg-[#E4E6EA] hover:bg-[#D1D5DB] border border-[#D1D5DB] text-[#50545C] rounded-2xl transition cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {onClose && (
            <button
              onClick={onClose}
              className="min-h-[44px] sm:min-h-0 px-4 py-2 rounded-2xl text-xs font-bold text-[#636870] hover:text-[#2B2D33] hover:bg-[#E4E6EA] transition cursor-pointer"
            >
              Volver al Aula
            </button>
          )}
        </div>
      </div>

      {/* Alertas */}
      {actionMsg && (
        <div className={`p-4 rounded-2xl border text-sm font-semibold flex items-center justify-between ${
          actionMsg.type === 'success'
            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
            : 'bg-rose-50 border-rose-200 text-rose-800'
        }`}>
          <span>{actionMsg.text}</span>
          <button onClick={() => setActionMsg(null)} className="text-xs font-bold underline ml-4 cursor-pointer">
            Cerrar
          </button>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB RESUMEN                                                   */}
      {/* ============================================================ */}
      {activeTab === 'summary' && (
        summaryLoading ? (
          <LoadingSkeleton variant="dashboard" />
        ) : summaryError ? (
          <ErrorState
            title="No pudimos cargar el resumen administrativo"
            message={summaryError}
            onRetry={loadSummary}
          />
        ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {kpiCards.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.key}
                  onClick={() => setActiveTab(card.tab)}
                  className={`group text-left p-6 bg-white rounded-3xl border ${card.border} shadow-sm hover:shadow-md transition-all cursor-pointer`}
                >
                  <div className="flex items-center justify-between mb-4">
                    <div className={`w-11 h-11 rounded-2xl ${card.bg} border ${card.border} flex items-center justify-center`}>
                      <Icon className={`w-5 h-5 ${card.iconColor}`} />
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#9EA3AC] group-hover:text-[#F2412C] transition-colors" />
                  </div>
                  <p className="text-3xl font-black text-[#2B2D33] leading-none mb-2">{card.value}</p>
                  <p className="text-xs font-semibold text-[#636870]">{card.label}</p>
                </button>
              );
            })}
          </div>

          <div className="bg-white rounded-3xl border border-[#D1D5DB] p-6 shadow-sm">
            <h2 className="text-base font-black text-[#2B2D33] mb-4">Accesos Rápidos</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { tab: 'orders' as const, icon: CreditCard, title: 'Gestionar Pagos', desc: 'Aprobar o rechazar órdenes' },
                { tab: 'sales-book' as const, icon: FileSpreadsheet, title: 'Libro de Ventas', desc: 'Filtrar ventas y exportar CSV' },
                { tab: 'videos' as const, icon: Video, title: 'Revisar Videos', desc: 'Aprobar o rechazar videos' },
                { tab: 'users' as const, icon: Users, title: 'Gestionar Usuarios', desc: 'Usuarios registrados en el sistema' },
                { tab: 'courses' as const, icon: BookOpen, title: 'Gestionar Cursos', desc: 'Cursos creados en la plataforma' },
              ].map(({ tab, icon: Icon, title, desc }) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className="flex items-center gap-3 p-4 rounded-2xl bg-[#E4E6EA] hover:bg-[#D1D5DB] text-left transition cursor-pointer"
                >
                  <Icon className="w-5 h-5 text-[#F2412C] shrink-0" />
                  <div>
                    <p className="text-xs font-bold text-[#2B2D33]">{title}</p>
                    <p className="text-[11px] text-[#636870]">{desc}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
        )
      )}

      {/* ============================================================ */}
      {/* TAB ÓRDENES Y PAGOS                                           */}
      {/* ============================================================ */}
      {activeTab === 'orders' && (
        <div className="bg-white rounded-[2rem] border border-[#D1D5DB] p-6 shadow-sm">

          {/* Encabezado + filtros */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-lg font-black text-[#2B2D33]">Cola de Pagos</h2>
              <p className="text-xs font-medium text-[#9EA3AC] mt-0.5">
                Haz clic en una fila para ver el detalle, comprobante y gestionar la orden
              </p>
            </div>
            <div className="flex items-center gap-1 bg-[#E4E6EA] p-1 rounded-2xl flex-wrap">
              {(
                [
                  { key: 'all', label: 'Todos' },
                  { key: 'pending', label: 'Pendiente' },
                  { key: 'paid', label: 'Pagado' },
                  { key: 'failed', label: 'Rechazado' },
                  { key: 'refunded', label: 'Reembolsado' },
                ] as const
              ).map(({ key, label }) => (
                <button
                  key={key}
                  onClick={() => setOrderFilter(key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                    orderFilter === key ? 'bg-white text-[#2B2D33] shadow-sm' : 'text-[#636870] hover:text-[#2B2D33]'
                  }`}
                >
                  {label}
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-black ${
                    orderFilter === key ? 'bg-[#F2412C] text-white' : 'bg-[#D1D5DB] text-[#636870]'
                  }`}>
                    {orderCounts[key]}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Tabla / Skeleton / Error / Estado Vacío */}
          {loading ? (
            <LoadingSkeleton variant="table" count={5} className="border-none shadow-none px-0" />
          ) : fetchError ? (
            <ErrorState
              compact
              title="No se pudieron cargar las órdenes"
              message={fetchError}
              onRetry={fetchData}
              className="border-none shadow-none"
            />
          ) : filteredOrders.length === 0 ? (
            <EmptyState
              compact
              icon={<CreditCard className="w-6 h-6" />}
              title={
                orderFilter !== 'all'
                  ? `No hay órdenes en estado "${orderFilter === 'pending' ? 'Pendiente' : orderFilter === 'paid' ? 'Pagado' : orderFilter === 'refunded' ? 'Reembolsado' : 'Rechazado'}"`
                  : 'No hay órdenes de pago registradas'
              }
              description="Cuando los estudiantes registren compras o suban comprobantes de transferencia aparecerán en esta cola."
              action={
                orderFilter !== 'all'
                  ? {
                      label: 'Ver todas las órdenes',
                      variant: 'secondary',
                      onClick: () => setOrderFilter('all'),
                    }
                  : {
                      label: 'Actualizar lista',
                      icon: <RefreshCw className="w-3.5 h-3.5" />,
                      variant: 'secondary',
                      onClick: fetchData,
                    }
              }
              className="border-none shadow-none"
            />
          ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E6EA] text-[#9EA3AC] uppercase tracking-wider font-bold">
                  <th className="pb-3 px-3">ID</th>
                  <th className="pb-3 px-3">Estudiante</th>
                  <th className="pb-3 px-3">Curso</th>
                  <th className="pb-3 px-3">Facturación</th>
                  <th className="pb-3 px-3">Monto</th>
                  <th className="pb-3 px-3">Estado</th>
                  <th className="pb-3 px-3">Fecha</th>
                  <th className="pb-3 px-3 text-center">
                    <Filter className="w-3.5 h-3.5 inline" />
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E6EA] font-medium text-[#2B2D33]">
                  {filteredOrders.map((ord) => (
                      <tr
                      key={ord.id}
                      onClick={() => {
                        setSelectedOrder(ord);
                        setShowRejectForm(false);
                        setRejectReason('');
                        setShowRefundForm(false);
                        setRefundReason('');
                      }}
                      className="hover:bg-[#E4E6EA]/40 transition cursor-pointer group"
                    >
                      <td className="py-4 px-3 font-bold text-[#2B2D33]">
                        <div>#{ord.id}</div>
                        {ord.status === 'paid' && ord.sale_number && (
                          <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono text-[10px]">
                            VTA-{String(ord.sale_number).padStart(6, '0')}
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-3">
                        <p className="font-bold text-[#2B2D33]">{ord.student_name ?? `Usuario #${ord.user_id}`}</p>
                        {ord.student_email && (
                          <p className="text-[11px] text-[#9EA3AC]">{ord.student_email}</p>
                        )}
                      </td>
                      <td className="py-4 px-3">{ord.course_title ?? `Curso #${ord.course_id}`}</td>
                      <td className="py-4 px-3 text-[11px]">
                        {ord.billing_nit || ord.billing_name ? (
                          <div>
                            <p className="font-bold text-[#2B2D33] truncate max-w-[140px]">
                              {ord.billing_name || 'Sin razón social'}
                            </p>
                            {ord.billing_nit && (
                              <p className="text-[#636870] font-mono">NIT/CI: {ord.billing_nit}</p>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#9EA3AC] italic">Sin datos</span>
                        )}
                      </td>
                      <td className="py-4 px-3 font-bold text-[#2B2D33]">{ord.amount} {ord.currency}</td>
                      <td className="py-4 px-3">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-bold text-[11px] border ${statusClasses(ord.status)}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${dotClasses(ord.status)}`} />
                          {statusLabel(ord.status)}
                        </span>
                      </td>
                      <td className="py-4 px-3 text-[#9EA3AC]">
                        {new Date(ord.created_at).toLocaleDateString('es-BO')}
                      </td>
                      <td className="py-4 px-3 text-center">
                        <Eye className="w-4 h-4 text-[#9EA3AC] group-hover:text-[#F2412C] transition-colors" />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB LIBRO DE VENTAS                                           */}
      {/* ============================================================ */}
      {activeTab === 'sales-book' && (
        <div className="space-y-6">
          {/* Tarjetas de totales */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-3xl border border-[#D1D5DB] p-5 shadow-xs">
              <span className="text-[10px] font-black uppercase tracking-wider text-[#636870]">
                Registros en vista
              </span>
              <p className="text-2xl font-black text-[#2B2D33] mt-1">
                {salesBook?.totals.totalCount ?? 0}
              </p>
              <p className="text-[11px] text-[#9EA3AC] mt-0.5">
                {salesBook?.totals.paidCount ?? 0} ventas pagadas confirmadas
              </p>
            </div>

            <div className="bg-white rounded-3xl border border-[#D1D5DB] p-5 shadow-xs">
              <span className="text-[10px] font-black uppercase tracking-wider text-[#636870]">
                Total recaudado (BOB)
              </span>
              <p className="text-2xl font-black text-[#F2412C] mt-1">
                {(salesBook?.totals.totalAmountBob ?? 0).toLocaleString('es-BO', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}{' '}
                BOB
              </p>
              <p className="text-[11px] text-[#9EA3AC] mt-0.5">Según filtros aplicados</p>
            </div>

            <div className="bg-white rounded-3xl border border-[#D1D5DB] p-5 shadow-xs flex flex-col justify-between">
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-[#636870]">
                  Total otras monedas (USD)
                </span>
                <p className="text-2xl font-black text-[#2B2D33] mt-1">
                  {(salesBook?.totals.totalAmountUsd ?? 0).toLocaleString('es-BO', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}{' '}
                  USD
                </p>
              </div>
              <p className="text-[11px] text-[#9EA3AC] mt-0.5">Solo ventas pagadas confirmadas</p>
            </div>
          </div>

          <div className="bg-white rounded-[2rem] border border-[#D1D5DB] p-6 shadow-sm space-y-5">
            {/* Encabezado + Exportación CSV */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-black text-[#2B2D33]">Libro de Ventas</h2>
                <p className="text-xs font-medium text-[#636870] mt-0.5">
                  Registro histórico de ventas con filtros por fecha, curso y estado, y exportación a CSV
                </p>
              </div>

              <button
                type="button"
                onClick={handleExportSalesCsv}
                disabled={exportingCsv || loading}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black shadow-sm transition cursor-pointer self-start sm:self-auto"
              >
                <Download className="w-4 h-4" />
                <span>{exportingCsv ? 'Exportando...' : 'Exportar CSV'}</span>
              </button>
            </div>

            {/* Filtros */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 p-4 rounded-2xl bg-[#F8F9FA] border border-[#E4E6EA] text-xs">
              <div>
                <label className="block text-[10px] font-black uppercase tracking-wider text-[#636870] mb-1">
                  Desde fecha
                </label>
                <div className="relative">
                  <Calendar className="w-3.5 h-3.5 text-[#9EA3AC] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    value={salesFrom}
                    onChange={(e) => setSalesFrom(e.target.value)}
                    className="w-full pl-8 pr-2.5 py-2 rounded-xl bg-white border border-[#D1D5DB] text-[#2B2D33] font-semibold focus:outline-none focus:border-[#F2412C]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase tracking-wider text-[#636870] mb-1">
                  Hasta fecha
                </label>
                <div className="relative">
                  <Calendar className="w-3.5 h-3.5 text-[#9EA3AC] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    value={salesTo}
                    onChange={(e) => setSalesTo(e.target.value)}
                    className="w-full pl-8 pr-2.5 py-2 rounded-xl bg-white border border-[#D1D5DB] text-[#2B2D33] font-semibold focus:outline-none focus:border-[#F2412C]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase tracking-wider text-[#636870] mb-1">
                  Curso
                </label>
                <select
                  value={salesCourseId}
                  onChange={(e) => setSalesCourseId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#D1D5DB] text-[#2B2D33] font-semibold focus:outline-none focus:border-[#F2412C]"
                >
                  <option value="">Todos los cursos</option>
                  {(salesBook?.courses || []).map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-black uppercase tracking-wider text-[#636870] mb-1">
                  Estado
                </label>
                <select
                  value={salesStatus}
                  onChange={(e) => setSalesStatus(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-[#D1D5DB] text-[#2B2D33] font-semibold focus:outline-none focus:border-[#F2412C]"
                >
                  <option value="paid">Pagado</option>
                  <option value="all">Todos los estados</option>
                  <option value="refunded">Reembolsado</option>
                  <option value="pending">Pendiente</option>
                  <option value="failed">Rechazado</option>
                </select>
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() => {
                    setSalesFrom('');
                    setSalesTo('');
                    setSalesCourseId('');
                    setSalesStatus('paid');
                  }}
                  className="w-full py-2 px-3 rounded-xl bg-white hover:bg-[#E4E6EA] border border-[#D1D5DB] text-[#2B2D33] font-bold transition cursor-pointer"
                >
                  Limpiar filtros
                </button>
              </div>
            </div>

            {/* Tabla / Skeleton / Error / Estado Vacío */}
            {loading ? (
              <LoadingSkeleton variant="table" count={5} className="border-none shadow-none px-0" />
            ) : fetchError ? (
              <ErrorState
                compact
                title="No se pudo cargar el libro de ventas"
                message={fetchError}
                onRetry={loadSalesBook}
                className="border-none shadow-none"
              />
            ) : !salesBook || salesBook.items.length === 0 ? (
              <EmptyState
                compact
                icon={<FileSpreadsheet className="w-6 h-6" />}
                title="Sin ventas para los filtros seleccionados"
                description="Ajusta el rango de fechas, el curso o el estado para visualizar registros."
                action={{
                  label: 'Restablecer filtros',
                  variant: 'secondary',
                  onClick: () => {
                    setSalesFrom('');
                    setSalesTo('');
                    setSalesCourseId('');
                    setSalesStatus('paid');
                  },
                }}
                className="border-none shadow-none"
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E4E6EA] text-[#9EA3AC] uppercase tracking-wider font-bold text-[10px]">
                      <th className="pb-3 px-3">Fecha</th>
                      <th className="pb-3 px-3">N° Venta</th>
                      <th className="pb-3 px-3">Estudiante</th>
                      <th className="pb-3 px-3">NIT / CI</th>
                      <th className="pb-3 px-3">Razón Social</th>
                      <th className="pb-3 px-3">Curso</th>
                      <th className="pb-3 px-3 text-right">Monto</th>
                      <th className="pb-3 px-3">Estado</th>
                      <th className="pb-3 px-3 text-center">Recibo</th>
                      <th className="pb-3 px-3 text-center">Factura</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4E6EA] font-medium text-[#2B2D33]">
                    {salesBook.items.map((item) => (
                      <tr key={item.id} className="hover:bg-[#E4E6EA]/35 transition">
                        <td className="py-3.5 px-3 text-[#636870] whitespace-nowrap">
                          {item.saleDate ? new Date(item.saleDate).toLocaleDateString('es-BO') : '—'}
                        </td>
                        <td className="py-3.5 px-3 font-mono font-bold text-[#2B2D33] whitespace-nowrap">
                          {item.formattedSaleNumber}
                        </td>
                        <td className="py-3.5 px-3">
                          <p className="font-bold text-[#2B2D33]">{item.studentName}</p>
                          {item.studentEmail && (
                            <p className="text-[11px] text-[#9EA3AC]">{item.studentEmail}</p>
                          )}
                        </td>
                        <td className="py-3.5 px-3 font-mono text-[11px] text-[#50545C]">
                          {item.billingNit || '—'}
                        </td>
                        <td className="py-3.5 px-3 text-[11px] text-[#2B2D33]">
                          {item.billingName || '—'}
                        </td>
                        <td className="py-3.5 px-3 font-semibold text-[#2B2D33] max-w-[200px] truncate">
                          {item.courseTitle}
                        </td>
                        <td className="py-3.5 px-3 text-right font-black text-[#2B2D33] whitespace-nowrap">
                          {item.amount.toLocaleString('es-BO', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}{' '}
                          {item.currency}
                        </td>
                        <td className="py-3.5 px-3">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-bold text-[10px] border ${statusClasses(item.status)}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${dotClasses(item.status)}`} />
                            {statusLabel(item.status)}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-center">
                          {item.status === 'paid' ? (
                            <button
                              type="button"
                              onClick={() => setReceiptModalOrderId(item.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#F4F5F7] hover:bg-[#2B2D33] hover:text-white text-[#2B2D33] border border-[#D1D5DB] text-[11px] font-bold transition cursor-pointer"
                            >
                              <Receipt className="w-3 h-3" />
                              <span>Ver</span>
                            </button>
                          ) : (
                            <span className="text-[#9EA3AC] text-[11px]">—</span>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-center">
                          {item.invoice ? (
                            <div className="inline-flex flex-col items-center gap-1">
                              <div className="flex items-center gap-1 flex-wrap justify-center">
                                {item.invoice.status === 'emitida' ? (
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                                    #{item.invoice.invoiceNumber}
                                  </span>
                                ) : (
                                  <span
                                    title={item.invoice.voidReason || undefined}
                                    className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200 text-[10px] font-bold line-through"
                                  >
                                    #{item.invoice.invoiceNumber} Anulada
                                  </span>
                                )}
                                {item.invoice.needsReview && (
                                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-[9px] font-black uppercase">
                                    En revisión
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (item.invoice!.fileUrl.startsWith('http')) {
                                      window.open(item.invoice!.fileUrl, '_blank', 'noopener,noreferrer');
                                    } else {
                                      setInvoicePreviewUrl({
                                        url: item.invoice!.fileUrl,
                                        title: `Factura #${item.invoice!.invoiceNumber}`,
                                      });
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#F4F5F7] hover:bg-[#2B2D33] hover:text-white text-[#2B2D33] border border-[#D1D5DB] text-[10px] font-bold transition cursor-pointer"
                                >
                                  <Eye className="w-2.5 h-2.5" />
                                  <span>Ver</span>
                                </button>
                                {item.invoice.status === 'emitida' && (
                                  <button
                                    type="button"
                                    onClick={() => openVoidInvoiceModal(item)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-50 hover:bg-rose-600 hover:text-white text-rose-700 border border-rose-200 text-[10px] font-bold transition cursor-pointer"
                                  >
                                    <X className="w-2.5 h-2.5" />
                                    <span>Anular</span>
                                  </button>
                                )}
                                {item.invoice.status === 'anulada' && item.status === 'paid' && (
                                  <button
                                    type="button"
                                    onClick={() => openRegisterInvoiceModal(item)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#F2412C]/10 hover:bg-[#F2412C] hover:text-white text-[#F2412C] border border-[#F2412C]/30 text-[10px] font-bold transition cursor-pointer"
                                  >
                                    <FileText className="w-2.5 h-2.5" />
                                    <span>Reemitir</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          ) : item.status === 'paid' ? (
                            <button
                              type="button"
                              onClick={() => openRegisterInvoiceModal(item)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#F2412C] hover:bg-[#d93824] text-white text-[11px] font-bold transition shadow-xs cursor-pointer"
                            >
                              <FileText className="w-3 h-3" />
                              <span>Registrar</span>
                            </button>
                          ) : (
                            <span className="text-[#9EA3AC] text-[11px]">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB VIDEOS                                                    */}
      {/* ============================================================ */}
      {activeTab === 'videos' && (
        <div className="bg-white rounded-[2rem] border border-[#D1D5DB] p-6 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-lg font-black text-[#2B2D33]">Videos Subidos por Docentes</h2>
              <p className="text-xs font-medium text-[#9EA3AC] mt-0.5">
                Flujo de aprobación: solo videos aprobados pueden publicarse en lecciones
              </p>
            </div>
            <span className="text-xs font-bold bg-[#E4E6EA] text-[#50545C] px-3 py-1 rounded-full">
              {videos.length} videos
            </span>
          </div>

          {loading ? (
            <LoadingSkeleton variant="table" count={5} className="border-none shadow-none px-0" />
          ) : fetchError ? (
            <ErrorState
              compact
              title="No se pudieron cargar los videos"
              message={fetchError}
              onRetry={fetchData}
              className="border-none shadow-none"
            />
          ) : videos.length === 0 ? (
            <EmptyState
              compact
              icon={<Video className="w-6 h-6" />}
              title="No hay videos registrados"
              description="Cuando los docentes carguen videos de YouTube para sus lecciones aparecerán aquí para revisión."
              action={{
                label: 'Actualizar lista',
                icon: <RefreshCw className="w-3.5 h-3.5" />,
                variant: 'secondary',
                onClick: fetchData,
              }}
              className="border-none shadow-none"
            />
          ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E6EA] text-[#9EA3AC] uppercase tracking-wider font-bold">
                  <th className="pb-3 px-3">ID</th>
                  <th className="pb-3 px-3">Título</th>
                  <th className="pb-3 px-3">Proveedor / Ref</th>
                  <th className="pb-3 px-3">Duración</th>
                  <th className="pb-3 px-3">Docente</th>
                  <th className="pb-3 px-3">Estado</th>
                  <th className="pb-3 px-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E6EA] font-medium text-[#2B2D33]">
                  {videos.map((vid) => (
                    <tr key={vid.id} className="hover:bg-[#E4E6EA]/40 transition">
                      <td className="py-4 px-3 font-bold text-[#2B2D33]">#{vid.id}</td>
                      <td className="py-4 px-3 font-bold text-[#2B2D33]">
                        {vid.title}
                        {vid.rejectionReason && (
                          <p className="text-[11px] font-normal text-rose-600 mt-0.5">Motivo: {vid.rejectionReason}</p>
                        )}
                      </td>
                      <td className="py-4 px-3">
                        <span className="uppercase text-[10px] font-bold bg-[#E4E6EA] text-[#50545C] px-2 py-0.5 rounded-md mr-1.5">
                          {vid.provider}
                        </span>
                        <a
                          href={`https://youtube.com/watch?v=${vid.providerRef}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#F2412C] hover:underline inline-flex items-center gap-1 font-mono text-[11px]"
                        >
                          {vid.providerRef} <ExternalLink className="w-3 h-3" />
                        </a>
                      </td>
                      <td className="py-4 px-3">
                        {vid.durationSeconds
                          ? `${Math.floor(vid.durationSeconds / 60)}m ${vid.durationSeconds % 60}s`
                          : <span className="text-[#9EA3AC] italic text-[11px]">Por definir</span>}
                      </td>
                      <td className="py-4 px-3">Docente #{vid.uploadedBy}</td>
                      <td className="py-4 px-3">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-bold text-[11px] border ${
                          vid.status === 'approved'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : vid.status === 'pending'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${
                            vid.status === 'approved' ? 'bg-emerald-500'
                            : vid.status === 'pending' ? 'bg-amber-500'
                            : 'bg-rose-500'
                          }`} />
                          {vid.status.toUpperCase()}
                        </span>
                      </td>
                      <td className="py-4 px-3 text-right">
                        {vid.status === 'pending' ? (
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => handleStartApproveVideo(vid)}
                              className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs shadow-sm transition inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" /> Aprobar
                            </button>
                            <button
                              onClick={() => setRejectingVideoId(vid.id)}
                              className="px-3 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl font-bold text-xs transition inline-flex items-center gap-1 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" /> Rechazar
                            </button>
                          </div>
                        ) : (
                          <span className="text-[#9EA3AC] font-semibold text-[11px]">Revisado</span>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB USUARIOS                                                  */}
      {/* ============================================================ */}
      {activeTab === 'users' && (
        <div className="bg-white rounded-[2rem] border border-[#D1D5DB] p-6 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-lg font-black text-[#2B2D33]">Usuarios Registrados</h2>
              <p className="text-xs font-medium text-[#9EA3AC] mt-0.5">
                Cuentas de estudiantes, docentes y administradores de EducaSuite 360
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold bg-[#E4E6EA] text-[#50545C] px-3 py-1 rounded-full">
                {users.length} usuarios
              </span>
              <button
                type="button"
                onClick={() => setShowNewUserModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#F2412C] hover:bg-[#d93824] text-white text-xs font-bold transition shadow-xs cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Crear Usuario
              </button>
            </div>
          </div>

          {loading ? (
            <LoadingSkeleton variant="table" count={5} className="border-none shadow-none px-0" />
          ) : fetchError ? (
            <ErrorState
              compact
              title="No se pudieron cargar los usuarios"
              message={fetchError}
              onRetry={fetchData}
              className="border-none shadow-none"
            />
          ) : users.length === 0 ? (
            <EmptyState
              compact
              icon={<Users className="w-6 h-6" />}
              title="No hay usuarios registrados"
              description="Crea una cuenta manualmente para empezar a gestionar estudiantes, docentes o administradores."
              action={{
                label: 'Crear Usuario',
                icon: <UserPlus className="w-3.5 h-3.5" />,
                onClick: () => setShowNewUserModal(true),
              }}
              className="border-none shadow-none"
            />
          ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E6EA] text-[#9EA3AC] uppercase tracking-wider font-bold">
                  <th className="pb-3 px-3">ID</th>
                  <th className="pb-3 px-3">Usuario</th>
                  <th className="pb-3 px-3">Email</th>
                  <th className="pb-3 px-3">Rol</th>
                  <th className="pb-3 px-3">Estado</th>
                  <th className="pb-3 px-3">Registrado el</th>
                  <th className="pb-3 px-3">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E6EA] font-medium text-[#2B2D33]">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-[#E4E6EA]/40 transition">
                      <td className="py-4 px-3 font-bold text-[#2B2D33]">#{u.id}</td>
                      <td className="py-4 px-3 font-bold text-[#2B2D33]">{u.fullName}</td>
                      <td className="py-4 px-3 text-[#636870]">{u.email}</td>
                      <td className="py-4 px-3">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full font-bold text-[10px] uppercase border ${
                          u.role === 'admin' || u.role === 'superadmin'
                            ? 'bg-[#F2412C]/10 text-[#F2412C] border-[#F2412C]/20'
                            : u.role === 'docente' || u.role === 'teacher'
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}>
                          {u.role}
                        </span>
                      </td>
                      <td className="py-4 px-3">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-bold text-[11px] border ${
                          u.isActive
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${u.isActive ? 'bg-emerald-500' : 'bg-rose-500'}`} />
                          {u.isActive ? 'Activo' : 'Inactivo'}
                        </span>
                      </td>
                      <td className="py-4 px-3 text-[#9EA3AC]">{new Date(u.createdAt).toLocaleDateString('es-BO')}</td>
                      <td className="py-4 px-3">
                        <div className="flex items-center gap-2">
                          <select
                            value={u.role}
                            onChange={(e) => handleUpdateUserRole(u.id, e.target.value)}
                            className="text-[11px] font-bold bg-white border border-[#D1D5DB] rounded-lg px-2 py-1 text-[#2B2D33] focus:outline-hidden"
                          >
                            <option value="estudiante">Estudiante</option>
                            <option value="docente">Docente</option>
                            <option value="admin">Admin</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => handleToggleUserStatus(u.id, u.isActive)}
                            className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                              u.isActive
                                ? 'bg-rose-50 text-rose-700 hover:bg-rose-100 border-rose-200'
                                : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-emerald-200'
                            }`}
                          >
                            {u.isActive ? 'Desactivar' : 'Activar'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB CURSOS                                                    */}
      {/* ============================================================ */}
      {activeTab === 'courses' && (
        <div className="bg-white rounded-[2rem] border border-[#D1D5DB] p-6 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-lg font-black text-[#2B2D33]">Cursos del Sistema</h2>
              <p className="text-xs font-medium text-[#9EA3AC] mt-0.5">
                Todos los cursos registrados en la plataforma EducaSuite 360
              </p>
            </div>
            <span className="text-xs font-bold bg-[#E4E6EA] text-[#50545C] px-3 py-1 rounded-full">
              {coursesList.length} cursos
            </span>
          </div>

          {loading ? (
            <LoadingSkeleton variant="table" count={5} className="border-none shadow-none px-0" />
          ) : fetchError ? (
            <ErrorState
              compact
              title="No se pudieron cargar los cursos"
              message={fetchError}
              onRetry={fetchData}
              className="border-none shadow-none"
            />
          ) : coursesList.length === 0 ? (
            <EmptyState
              compact
              icon={<BookOpen className="w-6 h-6" />}
              title="No hay cursos registrados"
              description="Los cursos creados por docentes aparecerán aquí para revisión y publicación."
              action={{
                label: 'Actualizar lista',
                icon: <RefreshCw className="w-3.5 h-3.5" />,
                variant: 'secondary',
                onClick: fetchData,
              }}
              className="border-none shadow-none"
            />
          ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E4E6EA] text-[#9EA3AC] uppercase tracking-wider font-bold">
                  <th className="pb-3 px-3">ID</th>
                  <th className="pb-3 px-3">Título</th>
                  <th className="pb-3 px-3">Categoría</th>
                  <th className="pb-3 px-3">Precio</th>
                  <th className="pb-3 px-3">Min Asistencia</th>
                  <th className="pb-3 px-3">Estado</th>
                  <th className="pb-3 px-3">Creado el</th>
                  <th className="pb-3 px-3 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E6EA] font-medium text-[#2B2D33]">
                  {coursesList.map((c) => (
                    <tr key={c.id} className="hover:bg-[#E4E6EA]/40 transition">
                      <td className="py-4 px-3 font-bold text-[#2B2D33]">#{c.id}</td>
                      <td className="py-4 px-3 font-bold text-[#2B2D33]">{c.title}</td>
                      <td className="py-4 px-3 text-[#636870]">{c.category || 'General'}</td>
                      <td className="py-4 px-3 font-bold text-[#2B2D33]">
                        {Number(c.price) === 0 ? (
                          <span className="text-emerald-600 font-bold">Gratis</span>
                        ) : (
                          `${c.price} ${c.currency}`
                        )}
                      </td>
                      <td className="py-4 px-3">{c.minWatchPercentage ?? 80}%</td>
                      <td className="py-4 px-3">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-bold text-[11px] border ${
                          c.status === 'published'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : c.status === 'draft'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-slate-100 text-slate-700 border-slate-300'
                        }`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${
                            c.status === 'published' ? 'bg-emerald-500' : 'bg-amber-500'
                          }`} />
                          {c.status === 'published' ? 'Publicado' : 'Borrador'}
                        </span>
                      </td>
                      <td className="py-4 px-3 text-[#9EA3AC]">{new Date(c.createdAt).toLocaleDateString('es-BO')}</td>
                      <td className="py-4 px-3 text-right">
                        <button
                          onClick={() => handleToggleCourseStatus(c.id, c.status)}
                          className={`px-3 py-1.5 rounded-xl font-bold text-xs transition cursor-pointer shadow-xs ${
                            c.status === 'published'
                              ? 'bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200'
                              : 'bg-emerald-600 text-white hover:bg-emerald-700'
                          }`}
                        >
                          {c.status === 'published' ? 'Despublicar' : 'Aprobar y Publicar'}
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB CONFIGURACIÓN DE PAGOS (CUENTA / QR / PLAZO)              */}
      {/* ============================================================ */}
      {activeTab === 'payment-settings' && (
        <div className="bg-white rounded-[2rem] border border-[#D1D5DB] p-6 sm:p-8 shadow-sm">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-lg font-black text-[#2B2D33]">Configuración de Cobros e Instrucciones</h2>
              <p className="text-xs font-medium text-[#636870] mt-0.5">
                Estos datos se muestran a los estudiantes en el checkout al comprar un curso de pago
              </p>
            </div>
          </div>

          {loading ? (
            <LoadingSkeleton variant="cards" count={2} />
          ) : fetchError ? (
            <ErrorState
              compact
              title="No se pudo cargar la configuración de pago"
              message={fetchError}
              onRetry={fetchData}
            />
          ) : (
            <form onSubmit={handleSavePaymentSettings} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-[#2B2D33] mb-1.5">Banco / Entidad Financiera *</label>
                  <input
                    type="text"
                    required
                    value={psBankName}
                    onChange={(e) => setPsBankName(e.target.value)}
                    placeholder="Ej. Banco Nacional de Bolivia (BNB)"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] border border-[#D1D5DB] text-[#2B2D33] focus:outline-none focus:ring-2 focus:ring-[#F2412C] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#2B2D33] mb-1.5">Número de Cuenta *</label>
                  <input
                    type="text"
                    required
                    value={psAccountNumber}
                    onChange={(e) => setPsAccountNumber(e.target.value)}
                    placeholder="Ej. 1000-234567-89"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] border border-[#D1D5DB] font-mono text-[#2B2D33] focus:outline-none focus:ring-2 focus:ring-[#F2412C] focus:bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#2B2D33] mb-1.5">Titular de la Cuenta *</label>
                  <input
                    type="text"
                    required
                    value={psAccountHolder}
                    onChange={(e) => setPsAccountHolder(e.target.value)}
                    placeholder="Ej. EducaSuite 360 S.R.L."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] border border-[#D1D5DB] text-[#2B2D33] focus:outline-none focus:ring-2 focus:ring-[#F2412C] focus:bg-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-[#2B2D33] mb-1.5">Tipo / Moneda *</label>
                    <input
                      type="text"
                      required
                      value={psAccountType}
                      onChange={(e) => setPsAccountType(e.target.value)}
                      placeholder="Caja de Ahorros (BOB)"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] border border-[#D1D5DB] text-[#2B2D33] focus:outline-none focus:ring-2 focus:ring-[#F2412C] focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-[#2B2D33] mb-1.5">Plazo (horas) *</label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={720}
                      value={psDeadlineHours}
                      onChange={(e) => setPsDeadlineHours(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] border border-[#D1D5DB] text-[#2B2D33] font-bold focus:outline-none focus:ring-2 focus:ring-[#F2412C] focus:bg-white"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                <div className="md:col-span-8 space-y-4 text-xs">
                  <div>
                    <label className="block font-bold text-[#2B2D33] mb-1.5">Instrucciones para el estudiante *</label>
                    <textarea
                      rows={4}
                      required
                      value={psInstructions}
                      onChange={(e) => setPsInstructions(e.target.value)}
                      placeholder="Indica pasos de transferencia, horario de verificación o canales de soporte..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] border border-[#D1D5DB] text-[#2B2D33] focus:outline-none focus:ring-2 focus:ring-[#F2412C] focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-[#2B2D33] mb-1.5">
                      Imagen del Código QR (URL o subir archivo)
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={psQrImageUrl}
                        onChange={(e) => setPsQrImageUrl(e.target.value)}
                        placeholder="https://... o sube una imagen de QR"
                        className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#F8F9FA] border border-[#D1D5DB] text-[#2B2D33] focus:outline-none focus:ring-2 focus:ring-[#F2412C] focus:bg-white"
                      />
                      <label className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#E4E6EA] hover:bg-[#D1D5DB] text-[#2B2D33] font-bold cursor-pointer transition shrink-0">
                        <Upload className="w-4 h-4 text-[#F2412C]" />
                        <span>Subir QR</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          onChange={handleQrFileChange}
                          className="hidden"
                        />
                      </label>
                      {psQrImageUrl && (
                        <button
                          type="button"
                          onClick={() => setPsQrImageUrl('')}
                          className="px-3 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold transition cursor-pointer shrink-0"
                        >
                          Quitar
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="md:col-span-4 bg-[#F8F9FA] border border-[#E4E6EA] rounded-2xl p-4 flex flex-col items-center justify-center text-center min-h-[180px]">
                  {psQrImageUrl ? (
                    <>
                      <img
                        src={psQrImageUrl}
                        alt="Vista previa QR"
                        className="w-36 h-36 object-contain rounded-xl bg-white border border-[#D1D5DB] p-2"
                      />
                      <span className="text-[11px] font-bold text-[#636870] mt-2">Vista previa del QR</span>
                    </>
                  ) : (
                    <div className="text-[#9EA3AC] space-y-1.5">
                      <QrCode className="w-8 h-8 mx-auto" />
                      <p className="text-xs font-bold">Sin QR configurado</p>
                      <p className="text-[11px]">Opcional: pega un enlace o sube la imagen del QR</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex justify-end pt-2 border-t border-[#E4E6EA]">
                <button
                  type="submit"
                  disabled={savingPaymentSettings}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-[#F2412C] hover:bg-[#d4321e] text-white text-xs font-black shadow-md shadow-[#F2412C]/20 transition cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingPaymentSettings ? 'Guardando...' : 'Guardar Datos de Pago'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL DETALLE DE ORDEN                                        */}
      {/* ============================================================ */}
      {selectedOrder && (
        <div className="fixed inset-0 bg-[#2B2D33]/50 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4 z-50">
          <div className="bg-white rounded-none sm:rounded-3xl border-0 sm:border border-[#D1D5DB] p-5 sm:p-6 max-w-lg w-full min-h-dvh sm:min-h-0 max-h-dvh sm:max-h-[90vh] overflow-y-auto shadow-2xl space-y-5">

            {/* Cabecera modal */}
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-black text-[#2B2D33]">
                  Orden #{selectedOrder.id}
                  {selectedOrder.status === 'paid' && selectedOrder.sale_number
                    ? ` · Venta VTA-${String(selectedOrder.sale_number).padStart(6, '0')}`
                    : ''}
                </h3>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-bold text-[11px] border mt-1 ${statusClasses(selectedOrder.status)}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${dotClasses(selectedOrder.status)}`} />
                  {statusLabel(selectedOrder.status)}
                </span>
              </div>
              <button
                onClick={() => {
                  setSelectedOrder(null);
                  setShowRejectForm(false);
                  setRejectReason('');
                  setShowRefundForm(false);
                  setRefundReason('');
                }}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[#E4E6EA] transition cursor-pointer text-[#636870]"
                aria-label="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Datos estudiante y curso */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-4 bg-[#E4E6EA] rounded-2xl">
                <div className="flex items-center gap-2 mb-2">
                  <User className="w-4 h-4 text-[#F2412C]" />
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#636870]">Estudiante</span>
                </div>
                <p className="text-sm font-bold text-[#2B2D33]">{selectedOrder.student_name ?? `ID #${selectedOrder.user_id}`}</p>
                {selectedOrder.student_email && (
                  <p className="text-[11px] text-[#636870] mt-0.5">{selectedOrder.student_email}</p>
                )}
              </div>
              <div className="p-4 bg-[#E4E6EA] rounded-2xl">
                <div className="flex items-center gap-2 mb-2">
                  <BookOpen className="w-4 h-4 text-[#F2412C]" />
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#636870]">Curso</span>
                </div>
                <p className="text-sm font-bold text-[#2B2D33]">{selectedOrder.course_title ?? `ID #${selectedOrder.course_id}`}</p>
              </div>
            </div>

            {/* Monto y fecha */}
            <div className="flex items-center gap-4 p-4 bg-[#E4E6EA] rounded-2xl">
              <div className="flex-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#636870] mb-1">Monto</p>
                <p className="text-2xl font-black text-[#2B2D33]">{selectedOrder.amount} {selectedOrder.currency}</p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#636870] mb-1">Fecha</p>
                <p className="text-sm font-semibold text-[#2B2D33]">
                  {new Date(selectedOrder.created_at).toLocaleDateString('es-BO', { year: 'numeric', month: 'long', day: 'numeric' })}
                </p>
              </div>
            </div>

            {/* Datos de facturación */}
            {(selectedOrder.billing_nit || selectedOrder.billing_name) && (
              <div className="p-4 bg-[#F8F9FA] rounded-2xl border border-[#D1D5DB] text-xs space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#636870]">Datos de Facturación</p>
                <p className="text-[#2B2D33]">
                  <strong>Razón Social:</strong> {selectedOrder.billing_name || '—'}
                </p>
                <p className="text-[#2B2D33]">
                  <strong>NIT / CI:</strong> <span className="font-mono">{selectedOrder.billing_nit || '—'}</span>
                </p>
              </div>
            )}

            {/* Comprobante */}
            <div>
              <div className="flex items-center gap-2 mb-2">
                <FileText className="w-4 h-4 text-[#636870]" />
                <span className="text-xs font-bold text-[#636870] uppercase tracking-wider">Comprobante</span>
              </div>
              {selectedOrder.receipt_url ? (
                <div className="p-3 bg-[#E4E6EA] rounded-xl border border-[#D1D5DB] space-y-2.5">
                  {(selectedOrder.receipt_url.startsWith('data:image/') ||
                    /\.(png|jpe?g|webp|gif)(\?|$)/i.test(selectedOrder.receipt_url)) && (
                    <div className="bg-white rounded-xl p-2 border border-[#D1D5DB] flex justify-center">
                      <img
                        src={selectedOrder.receipt_url}
                        alt="Comprobante adjunto"
                        className="max-h-56 rounded-lg object-contain"
                      />
                    </div>
                  )}
                  {!selectedOrder.receipt_url.startsWith('data:') && (
                    <p className="text-xs font-mono text-[#50545C] break-all">{selectedOrder.receipt_url}</p>
                  )}
                  <a
                    href={selectedOrder.receipt_url}
                    target="_blank"
                    rel="noreferrer"
                    download={selectedOrder.receipt_url.startsWith('data:') ? `comprobante-orden-${selectedOrder.id}` : undefined}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F2412C] hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />{' '}
                    {selectedOrder.receipt_url.startsWith('data:') ? 'Descargar / abrir comprobante' : 'Abrir comprobante'}
                  </a>
                </div>
              ) : (
                <div className="p-3 bg-[#E4E6EA] rounded-xl border border-[#D1D5DB] flex items-center gap-2 text-[#9EA3AC]">
                  <AlertCircle className="w-4 h-4" />
                  <span className="text-xs">Sin comprobante adjunto</span>
                </div>
              )}
            </div>

            {/* Acciones (solo si está pendiente) */}
            {selectedOrder.status === 'pending' && !showRejectForm && (
              <div className="flex items-center gap-3 pt-2">
                <button
                  onClick={() => handleConfirmOrder(selectedOrder.id)}
                  className="flex-1 py-2.5 bg-[#F2412C] hover:bg-[#d4321e] text-white rounded-2xl font-bold text-sm transition inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Check className="w-4 h-4 stroke-[3]" /> Aprobar Pago
                </button>
                <button
                  onClick={() => setShowRejectForm(true)}
                  className="flex-1 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-2xl font-bold text-sm transition inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <X className="w-4 h-4" /> Rechazar Orden
                </button>
              </div>
            )}

            {/* Formulario de rechazo */}
            {selectedOrder.status === 'pending' && showRejectForm && (
              <div className="space-y-3 pt-2">
                <div>
                  <label className="text-xs font-bold text-[#2B2D33] block mb-1.5">
                    Motivo del rechazo <span className="text-[#F2412C]">*</span>
                  </label>
                  <textarea
                    rows={3}
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Ej. El comprobante no corresponde al monto, imagen ilegible..."
                    className="w-full p-3 rounded-2xl bg-[#E4E6EA] border border-[#D1D5DB] text-xs font-medium focus:outline-none focus:border-[#F2412C] resize-none"
                  />
                  {rejectReason.trim().length > 0 && rejectReason.trim().length < 5 && (
                    <p className="text-[11px] text-[#F2412C] mt-1">Mínimo 5 caracteres</p>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => { setShowRejectForm(false); setRejectReason(''); }}
                    className="flex-1 py-2 rounded-2xl text-xs font-bold text-[#636870] hover:bg-[#E4E6EA] transition cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={handleRejectOrder}
                    disabled={rejectReason.trim().length < 5}
                    className="flex-1 py-2 rounded-2xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50 cursor-pointer transition"
                  >
                    Confirmar Rechazo
                  </button>
                </div>
              </div>
            )}

            {/* Reembolso ya registrado */}
            {selectedOrder.status === 'refunded' && (
              <div className="p-4 bg-purple-50 border border-purple-200 rounded-2xl text-xs space-y-1">
                <p className="text-[10px] font-black uppercase tracking-wider text-purple-800">
                  Reembolso procesado {selectedOrder.refunded_at ? `· ${new Date(selectedOrder.refunded_at).toLocaleDateString('es-BO')}` : ''}
                </p>
                <p className="text-purple-950">
                  <strong>Motivo:</strong> {selectedOrder.refund_reason || 'Registrado en bitácora administrativa.'}
                </p>
              </div>
            )}

            {/* Acción de reembolso (solo órdenes pagadas) */}
            {selectedOrder.status === 'paid' && !showRefundForm && (
              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setReceiptModalOrderId(selectedOrder.id)}
                  className="flex-1 py-2.5 bg-[#F4F5F7] hover:bg-[#E4E6EA] text-[#2B2D33] border border-[#D1D5DB] rounded-2xl font-bold text-xs transition inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Receipt className="w-4 h-4 text-[#F2412C]" /> Ver Recibo
                </button>
                <button
                  type="button"
                  onClick={() => { setShowRefundForm(true); setRefundReason(''); }}
                  className="flex-1 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-2xl font-bold text-xs transition inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" /> Reembolsar Orden
                </button>
              </div>
            )}

            {/* Formulario de reembolso con motivo obligatorio */}
            {selectedOrder.status === 'paid' && showRefundForm && (
              <div className="space-y-3 pt-2 p-4 rounded-2xl bg-purple-50/70 border border-purple-200">
                <div>
                  <label className="text-xs font-bold text-[#2B2D33] block mb-1">
                    Motivo obligatorio del reembolso <span className="text-[#F2412C]">*</span>
                  </label>
                  <p className="text-[11px] text-[#636870] mb-2">
                    Al confirmar, la orden pasará a <strong>Reembolsado</strong>, se retirará el acceso al curso, se notificará al estudiante y quedará en la bitácora.
                  </p>
                  <textarea
                    rows={3}
                    value={refundReason}
                    onChange={(e) => setRefundReason(e.target.value)}
                    placeholder="Ej. Solicitud de devolución dentro del plazo, pago duplicado..."
                    className="w-full p-3 rounded-2xl bg-white border border-purple-300 text-xs font-medium focus:outline-none focus:border-purple-600 resize-none"
                  />
                  {refundReason.trim().length > 0 && refundReason.trim().length < 5 && (
                    <p className="text-[11px] text-[#F2412C] mt-1">Mínimo 5 caracteres</p>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => { setShowRefundForm(false); setRefundReason(''); }}
                    className="flex-1 py-2 rounded-2xl text-xs font-bold text-[#636870] hover:bg-white transition cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleRefundOrder}
                    disabled={refundReason.trim().length < 5 || refundingOrder}
                    className="flex-1 py-2 rounded-2xl text-xs font-bold bg-purple-600 hover:bg-purple-700 text-white disabled:opacity-50 cursor-pointer transition"
                  >
                    {refundingOrder ? 'Procesando...' : 'Confirmar Reembolso'}
                  </button>
                </div>
              </div>
            )}

            {/* Si no es pendiente ni pagada */}
            {selectedOrder.status !== 'pending' && selectedOrder.status !== 'paid' && (
              <p className="text-center text-xs text-[#9EA3AC] italic pt-2">
                Esta orden ya fue procesada y no puede modificarse.
              </p>
            )}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL APROBAR VIDEO                                           */}
      {/* ============================================================ */}
      {approvingVideo && (
        <div className="fixed inset-0 bg-[#2B2D33]/60 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4 z-50">
          <div className="bg-[#2B2D33] rounded-none sm:rounded-3xl border-0 sm:border border-[#40444B] p-5 sm:p-6 max-w-md w-full min-h-dvh sm:min-h-0 flex flex-col justify-center shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center">
                <Check className="w-5 h-5 stroke-[3]" />
              </div>
              <div>
                <h3 className="text-base font-black text-white">Aprobar Video #{approvingVideo.id}</h3>
                <p className="text-xs text-[#9EA3AC]">Define la duración académica requerida</p>
              </div>
            </div>

            <div className="p-3 bg-[#1A1C20] rounded-xl border border-[#363940]">
              <p className="text-xs font-bold text-white truncate">{approvingVideo.title}</p>
              <p className="text-[11px] font-mono text-[#9EA3AC] mt-0.5">ID: {approvingVideo.providerRef}</p>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-[#E4E6EA] block">Duración del video *</label>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="text-[10px] text-[#9EA3AC] block mb-1">Minutos:</span>
                  <input
                    type="number" min="0" value={approvalMinutes}
                    onChange={(e) => setApprovalMinutes(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-[#1A1C20] border border-[#40444B] text-xs font-bold text-white focus:outline-none focus:border-[#F2412C]"
                  />
                </div>
                <div>
                  <span className="text-[10px] text-[#9EA3AC] block mb-1">Segundos:</span>
                  <input
                    type="number" min="0" max="59" value={approvalSeconds}
                    onChange={(e) => setApprovalSeconds(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-[#1A1C20] border border-[#40444B] text-xs font-bold text-white focus:outline-none focus:border-[#F2412C]"
                  />
                </div>
              </div>
              <p className="text-[11px] text-[#9EA3AC]">
                Total: <b className="text-white">{(parseInt(approvalMinutes) || 0) * 60 + (parseInt(approvalSeconds) || 0)}</b> segundos
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setApprovingVideo(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-[#9EA3AC] hover:bg-[#363940] transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmApproveVideo}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer"
              >
                Confirmar Aprobación
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL RECHAZAR VIDEO                                          */}
      {/* ============================================================ */}
      {rejectingVideoId && (
        <div className="fixed inset-0 bg-[#2B2D33]/40 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4 z-50">
          <div className="bg-white rounded-none sm:rounded-3xl border-0 sm:border border-[#D1D5DB] p-6 sm:p-8 max-w-md w-full min-h-dvh sm:min-h-0 flex flex-col justify-center shadow-2xl">
            <h3 className="text-lg font-black text-[#2B2D33]">Motivo del Rechazo</h3>
            <p className="text-xs text-[#636870] mt-1">
              Es obligatorio indicar la razón por la cual este video no es apto
            </p>
            <textarea
              rows={3} required value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
              placeholder="Ej. El audio tiene demasiado ruido..."
              className="w-full mt-4 p-3 rounded-2xl bg-[#E4E6EA] border border-[#D1D5DB] text-xs font-medium focus:outline-none focus:border-[#F2412C]"
            />
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                onClick={() => { setRejectingVideoId(null); setRejectionReason(''); }}
                className="px-4 py-2 rounded-xl text-xs font-bold text-[#636870] hover:bg-[#E4E6EA] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={handleRejectVideo}
                disabled={!rejectionReason.trim()}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50 cursor-pointer"
              >
                Confirmar Rechazo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL CREAR USUARIO                                           */}
      {/* ============================================================ */}
      {showNewUserModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4">
          <div className="bg-white rounded-none sm:rounded-3xl border-0 sm:border border-[#D1D5DB] max-w-md w-full min-h-dvh sm:min-h-0 max-h-dvh sm:max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#E4E6EA]">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-[#F2412C]/10 flex items-center justify-center text-[#F2412C]">
                  <UserPlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-black text-[#2B2D33]">Crear Nuevo Usuario</h3>
                  <p className="text-[11px] text-[#636870]">Añadir docente, administrador o estudiante</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowNewUserModal(false)}
                className="p-1 rounded-lg hover:bg-[#E4E6EA] text-[#636870] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-[#2B2D33] mb-1">Nombre Completo</label>
                <input
                  type="text"
                  required
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  placeholder="Ej. Ing. Carlos Mendoza"
                  className="w-full px-3 py-2 rounded-xl border border-[#D1D5DB] bg-white text-[#2B2D33] focus:outline-hidden focus:border-[#F2412C]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#2B2D33] mb-1">Correo Electrónico</label>
                <input
                  type="email"
                  required
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  placeholder="docente@ejemplo.com"
                  className="w-full px-3 py-2 rounded-xl border border-[#D1D5DB] bg-white text-[#2B2D33] focus:outline-hidden focus:border-[#F2412C]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#2B2D33] mb-1">Contraseña Inicial</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newUserPassword}
                  onChange={(e) => setNewUserPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full px-3 py-2 rounded-xl border border-[#D1D5DB] bg-white text-[#2B2D33] focus:outline-hidden focus:border-[#F2412C]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#2B2D33] mb-1">Rol en el Sistema</label>
                <select
                  value={newUserRole}
                  onChange={(e: any) => setNewUserRole(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#D1D5DB] bg-white text-[#2B2D33] font-bold focus:outline-hidden focus:border-[#F2412C]"
                >
                  <option value="docente">Docente (crea cursos y sube videos)</option>
                  <option value="admin">Administrador (gestiona pagos y videos)</option>
                  <option value="estudiante">Estudiante</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E4E6EA]">
                <button
                  type="button"
                  onClick={() => setShowNewUserModal(false)}
                  className="px-4 py-2 rounded-xl border border-[#D1D5DB] text-[#555861] font-bold hover:bg-[#E4E6EA] transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={userActionLoading}
                  className="px-4 py-2 rounded-xl bg-[#F2412C] hover:bg-[#d93824] text-white font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {userActionLoading ? 'Creando...' : 'Crear Usuario'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <SaleReceiptModal
        isOpen={receiptModalOrderId !== null}
        orderId={receiptModalOrderId}
        onClose={() => setReceiptModalOrderId(null)}
      />

      {/* Modal: Registrar Factura */}
      {invoiceTargetItem && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4">
          <div className="bg-white border-0 sm:border border-[#D1D5DB] rounded-none sm:rounded-3xl max-w-md w-full min-h-dvh sm:min-h-0 max-h-dvh sm:max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E4E6EA]">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#F2412C]" />
                <div>
                  <h3 className="text-base font-black text-[#2B2D33]">Registrar Factura</h3>
                  <p className="text-[11px] text-[#555861]">
                    Orden #{invoiceTargetItem.id} • {invoiceTargetItem.studentName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInvoiceTargetItem(null)}
                className="p-1.5 rounded-xl text-[#555861] hover:text-[#2B2D33] hover:bg-[#F4F5F7] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRegisterInvoice} className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-bold text-[#2B2D33] mb-1">
                  Número de Factura *
                </label>
                <input
                  type="text"
                  required
                  value={invNumber}
                  onChange={(e) => setInvNumber(e.target.value)}
                  placeholder="Ej. FAC-000123"
                  className="w-full px-3 py-2 rounded-xl border border-[#D1D5DB] bg-white text-[#2B2D33] font-medium focus:outline-hidden focus:border-[#F2412C]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#2B2D33] mb-1">
                  Fecha de Emisión
                </label>
                <input
                  type="date"
                  value={invIssuedAt}
                  onChange={(e) => setInvIssuedAt(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#D1D5DB] bg-white text-[#2B2D33] font-medium focus:outline-hidden focus:border-[#F2412C]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#2B2D33] mb-1">
                  Archivo PDF / Imagen o Enlace de la Factura *
                </label>
                <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-dashed border-[#D1D5DB] bg-[#F8F9FA] hover:border-[#F2412C] text-[#2B2D33] font-bold cursor-pointer transition mb-2">
                  <Upload className="w-4 h-4 text-[#F2412C]" />
                  <span>{invFileName ? invFileName : 'Subir PDF o imagen (máx. 2.5 MB)'}</span>
                  <input
                    type="file"
                    accept="application/pdf,image/*"
                    onChange={handleInvoiceFileChange}
                    className="hidden"
                  />
                </label>
                <input
                  type="text"
                  value={invFileUrl.startsWith('data:') ? '' : invFileUrl}
                  onChange={(e) => {
                    setInvFileUrl(e.target.value);
                    setInvFileName('');
                  }}
                  placeholder="O pega un enlace externo https://..."
                  className="w-full px-3 py-2 rounded-xl border border-[#D1D5DB] bg-white text-[#2B2D33] text-xs focus:outline-hidden focus:border-[#F2412C]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E4E6EA]">
                <button
                  type="button"
                  onClick={() => setInvoiceTargetItem(null)}
                  className="px-4 py-2 rounded-xl border border-[#D1D5DB] text-[#555861] font-bold hover:bg-[#E4E6EA] transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingInvoice}
                  className="px-4 py-2 rounded-xl bg-[#F2412C] hover:bg-[#d93824] text-white font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {savingInvoice ? 'Guardando...' : 'Guardar y Notificar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Anular Factura */}
      {voidTargetItem && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4">
          <div className="bg-white border-0 sm:border border-[#D1D5DB] rounded-none sm:rounded-3xl max-w-md w-full min-h-dvh sm:min-h-0 max-h-dvh sm:max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E4E6EA]">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-rose-600" />
                <div>
                  <h3 className="text-base font-black text-[#2B2D33]">Anular Factura</h3>
                  <p className="text-[11px] text-[#555861]">
                    Factura #{voidTargetItem.invoice?.invoiceNumber} • Orden #{voidTargetItem.id}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setVoidTargetItem(null)}
                className="p-1.5 rounded-xl text-[#555861] hover:text-[#2B2D33] hover:bg-[#F4F5F7] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleVoidInvoice} className="space-y-3 text-xs">
              <p className="text-[#555861]">
                Esta acción marcará la factura como <strong className="text-rose-600">anulada</strong> y quedará registrada en la bitácora de auditoría.
              </p>
              <div>
                <label className="block text-[11px] font-bold text-[#2B2D33] mb-1">
                  Motivo de anulación * (mínimo 5 caracteres)
                </label>
                <textarea
                  required
                  minLength={5}
                  rows={3}
                  value={voidReason}
                  onChange={(e) => setVoidReason(e.target.value)}
                  placeholder="Ej. Error en NIT del cliente / Reembolso procesado"
                  className="w-full px-3 py-2 rounded-xl border border-[#D1D5DB] bg-white text-[#2B2D33] focus:outline-hidden focus:border-rose-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E4E6EA]">
                <button
                  type="button"
                  onClick={() => setVoidTargetItem(null)}
                  className="px-4 py-2 rounded-xl border border-[#D1D5DB] text-[#555861] font-bold hover:bg-[#E4E6EA] transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={voidingInvoice || voidReason.trim().length < 5}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {voidingInvoice ? 'Anulando...' : 'Confirmar Anulación'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Vista Previa de Factura */}
      {invoicePreviewUrl && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4">
          <div className="bg-white border-0 sm:border border-[#D1D5DB] rounded-none sm:rounded-3xl max-w-2xl w-full h-dvh sm:h-auto max-h-dvh sm:max-h-[92vh] p-4 sm:p-6 shadow-2xl flex flex-col justify-between gap-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E4E6EA]">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#F2412C]" />
                <h3 className="text-base font-black text-[#2B2D33]">{invoicePreviewUrl.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setInvoicePreviewUrl(null)}
                className="p-1.5 rounded-xl text-[#555861] hover:text-[#2B2D33] hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-[#F8F9FA] rounded-2xl p-4 flex items-center justify-center max-h-[70vh] overflow-auto border border-[#D1D5DB]">
              {invoicePreviewUrl.url.startsWith('data:application/pdf') || /\.pdf(\?|$)/i.test(invoicePreviewUrl.url) ? (
                <iframe
                  src={invoicePreviewUrl.url}
                  title={invoicePreviewUrl.title}
                  className="w-full h-[55vh] rounded-xl border border-[#D1D5DB] bg-white"
                />
              ) : (
                <img
                  src={invoicePreviewUrl.url}
                  alt={invoicePreviewUrl.title}
                  className="max-h-[60vh] max-w-full rounded-xl object-contain shadow-sm"
                />
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <a
                href={invoicePreviewUrl.url}
                download={`${invoicePreviewUrl.title.replace(/\s+/g, '_')}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#F2412C] hover:bg-[#d93824] text-white text-xs font-bold rounded-xl transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Descargar</span>
              </a>
              <button
                type="button"
                onClick={() => setInvoicePreviewUrl(null)}
                className="px-4 py-2 bg-[#2B2D33] hover:bg-[#1E2024] text-white text-xs font-bold rounded-xl transition cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
