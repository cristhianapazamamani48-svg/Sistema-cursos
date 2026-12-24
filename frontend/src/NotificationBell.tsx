import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Bell,
  BellOff,
  Check,
  CheckCheck,
  CreditCard,
  Award,
  Video,
  MessageSquare,
  ClipboardCheck,
  Loader2,
  RotateCcw,
  AlertCircle,
  FileText,
} from 'lucide-react';
import { api } from './api';

export interface NotificationItem {
  id: number;
  userId: number;
  type: string;
  title: string;
  message: string;
  link: string | null;
  metadata: Record<string, any> | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

interface NotificationBellProps {
  currentUser: { id: number; role: string } | null;
  variant?: 'light' | 'dark' | 'adaptive';
  onNavigateNotification?: (item: NotificationItem) => void;
  showToast?: (type: 'success' | 'error' | 'info', message: string) => void;
}

const POLL_INTERVAL_MS = 30_000;

function formatRelativeTime(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'Hace un momento';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Hace ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Ayer';
  if (diffDays < 7) return `Hace ${diffDays} días`;
  return date.toLocaleDateString('es-BO', { day: '2-digit', month: 'short' });
}

function getNotificationVisual(type: string) {
  switch (type) {
    case 'payment_approved':
      return {
        icon: CreditCard,
        bgClass: 'bg-emerald-50 text-emerald-600 border-emerald-200',
      };
    case 'payment_rejected':
      return {
        icon: CreditCard,
        bgClass: 'bg-red-50 text-red-600 border-red-200',
      };
    case 'payment_receipt_uploaded':
      return {
        icon: CreditCard,
        bgClass: 'bg-amber-50 text-amber-600 border-amber-200',
      };
    case 'order_refunded':
      return {
        icon: CreditCard,
        bgClass: 'bg-purple-50 text-purple-600 border-purple-200',
      };
    case 'invoice_issued':
      return {
        icon: FileText,
        bgClass: 'bg-emerald-50 text-emerald-600 border-emerald-200',
      };
    case 'grade_published':
      return {
        icon: ClipboardCheck,
        bgClass: 'bg-indigo-50 text-indigo-600 border-indigo-200',
      };
    case 'certificate_issued':
      return {
        icon: Award,
        bgClass: 'bg-amber-50 text-amber-600 border-amber-200',
      };
    case 'video_approved':
      return {
        icon: Video,
        bgClass: 'bg-emerald-50 text-emerald-600 border-emerald-200',
      };
    case 'video_rejected':
      return {
        icon: Video,
        bgClass: 'bg-red-50 text-red-600 border-red-200',
      };
    case 'forum_reply':
      return {
        icon: MessageSquare,
        bgClass: 'bg-[#F2412C]/10 text-[#F2412C] border-[#F2412C]/20',
      };
    default:
      return {
        icon: Bell,
        bgClass: 'bg-[#F4F5F7] text-[#555861] border-[#D1D5DB]',
      };
  }
}

export default function NotificationBell({
  currentUser,
  variant = 'light',
  onNavigateNotification,
  showToast,
}: NotificationBellProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [markingId, setMarkingId] = useState<number | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);

  const fetchNotifications = useCallback(
    async (silent = false) => {
      if (!currentUser) return;
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const res = await api('/api/notifications?limit=30', {
          skipAuthRedirect: silent,
        });
        if (res.ok) {
          const data = await res.json();
          setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
          setUnreadCount(Number(data.unreadCount) || 0);
          setError(null);
        } else if (!silent) {
          setError('No se pudieron cargar las notificaciones.');
        }
      } catch {
        if (!silent) {
          setError('Error de conexión al cargar notificaciones.');
        }
      } finally {
        if (!silent) {
          setLoading(false);
        }
      }
    },
    [currentUser],
  );

  // Carga inicial y refresco automático cada 30 segundos
  useEffect(() => {
    if (!currentUser) {
      setNotifications([]);
      setUnreadCount(0);
      setIsOpen(false);
      return;
    }

    fetchNotifications(false);
    const intervalId = window.setInterval(() => {
      fetchNotifications(true);
    }, POLL_INTERVAL_MS);

    return () => window.clearInterval(intervalId);
  }, [currentUser?.id, fetchNotifications]);

  // Al abrir el panel, refresca silenciosamente para mostrar lo más reciente
  useEffect(() => {
    if (isOpen && currentUser) {
      fetchNotifications(true);
    }
  }, [isOpen, currentUser, fetchNotifications]);

  // Cerrar al hacer clic fuera o presionar Escape
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleMarkAsRead = async (item: NotificationItem) => {
    if (item.isRead) return;
    setMarkingId(item.id);
    try {
      const res = await api(`/api/notifications/${item.id}/read`, {
        method: 'PATCH',
      });
      if (res.ok) {
        const data = await res.json();
        setNotifications((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, isRead: true, readAt: new Date().toISOString() } : n)),
        );
        if (typeof data.unreadCount === 'number') {
          setUnreadCount(data.unreadCount);
        } else {
          setUnreadCount((prev) => Math.max(0, prev - 1));
        }
      } else {
        showToast?.('error', 'No se pudo marcar la notificación como leída.');
      }
    } catch {
      showToast?.('error', 'Error de conexión al actualizar la notificación.');
    } finally {
      setMarkingId(null);
    }
  };

  const handleMarkAllAsRead = async () => {
    if (unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    try {
      const res = await api('/api/notifications/read-all', {
        method: 'PATCH',
      });
      if (res.ok) {
        const nowIso = new Date().toISOString();
        setNotifications((prev) =>
          prev.map((n) => (n.isRead ? n : { ...n, isRead: true, readAt: nowIso })),
        );
        setUnreadCount(0);
        showToast?.('success', 'Todas las notificaciones marcadas como leídas.');
      } else {
        showToast?.('error', 'No se pudieron marcar todas como leídas.');
      }
    } catch {
      showToast?.('error', 'Error de conexión al marcar notificaciones.');
    } finally {
      setMarkingAll(false);
    }
  };

  const handleItemClick = async (item: NotificationItem) => {
    if (!item.isRead) {
      await handleMarkAsRead(item);
    }
    if (onNavigateNotification && (item.link || item.metadata)) {
      setIsOpen(false);
      onNavigateNotification(item);
    }
  };

  if (!currentUser) return null;

  const buttonTheme =
    variant === 'dark'
      ? 'bg-[#363940] text-white hover:bg-[#40444B] border-white/10'
      : variant === 'adaptive'
        ? 'bg-[#363940] md:bg-[#F4F5F7] text-white md:text-[#2B2D33] hover:bg-[#40444B] md:hover:bg-[#E4E6EA] border-white/10 md:border-[#D1D5DB]/80'
        : 'bg-[#F4F5F7] text-[#2B2D33] hover:bg-[#E4E6EA] border-[#D1D5DB]/80';

  const badgeRing = variant === 'adaptive' ? 'ring-[#2B2D33] md:ring-white' : variant === 'dark' ? 'ring-[#2B2D33]' : 'ring-white';

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`relative p-2.5 rounded-xl border transition cursor-pointer flex items-center justify-center ${buttonTheme}`}
        aria-label={`Notificaciones${unreadCount > 0 ? ` (${unreadCount} sin leer)` : ''}`}
        aria-expanded={isOpen}
        title="Notificaciones"
      >
        <Bell className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
        {unreadCount > 0 && (
          <span
            className={`absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#F2412C] text-white text-[10px] font-black flex items-center justify-center shadow-sm ring-2 ${badgeRing}`}
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Panel de notificaciones"
          className="fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2.5 w-auto sm:w-96 bg-white rounded-2xl border border-[#D1D5DB] shadow-2xl overflow-hidden z-50 animate-fade-in"
        >
          {/* Cabecera del panel */}
          <div className="px-4 py-3.5 border-b border-[#E4E6EA] bg-[#FAFAFB] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <h3 className="text-sm font-black text-[#2B2D33]">Notificaciones</h3>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-[#F2412C]/10 text-[#F2412C] text-[10px] font-extrabold">
                  {unreadCount} {unreadCount === 1 ? 'nueva' : 'nuevas'}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleMarkAllAsRead}
              disabled={unreadCount === 0 || markingAll}
              className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#F2412C] hover:text-[#D93522] disabled:text-[#9EA3AC] disabled:cursor-not-allowed transition cursor-pointer px-2 py-1 rounded-lg hover:bg-[#F2412C]/10 disabled:hover:bg-transparent"
            >
              {markingAll ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCheck className="w-3.5 h-3.5" />
              )}
              <span>Marcar todas</span>
            </button>
          </div>

          {/* Contenido / Lista */}
          <div className="max-h-[70vh] sm:max-h-[420px] overflow-y-auto divide-y divide-[#F0F1F4]">
            {loading && notifications.length === 0 ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3].map((idx) => (
                  <div key={idx} className="flex items-start gap-3 animate-pulse">
                    <div className="w-9 h-9 rounded-xl bg-[#E4E6EA] shrink-0" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3 w-2/3 rounded bg-[#E4E6EA]" />
                      <div className="h-2.5 w-full rounded bg-[#F0F1F4]" />
                    </div>
                  </div>
                ))}
              </div>
            ) : error ? (
              <div className="p-6 text-center space-y-3">
                <div className="w-10 h-10 rounded-xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mx-auto">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <p className="text-xs font-semibold text-[#555861]">{error}</p>
                <button
                  type="button"
                  onClick={() => fetchNotifications(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F4F5F7] hover:bg-[#E4E6EA] text-[#2B2D33] text-xs font-bold transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reintentar</span>
                </button>
              </div>
            ) : notifications.length === 0 ? (
              <div className="px-6 py-10 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-[#F4F5F7] border border-[#E4E6EA] text-[#9EA3AC] flex items-center justify-center mx-auto">
                  <BellOff className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-black text-[#2B2D33]">Sin notificaciones</p>
                  <p className="text-xs text-[#555861] leading-relaxed">
                    Todo está al día. Aquí recibirás avisos sobre pagos, notas, certificados, videos y respuestas en foros.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fetchNotifications(false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F4F5F7] hover:bg-[#E4E6EA] text-[#2B2D33] text-[11px] font-bold transition cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Actualizar</span>
                </button>
              </div>
            ) : (
              notifications.map((item) => {
                const { icon: TypeIcon, bgClass } = getNotificationVisual(item.type);
                const isClickable = Boolean(item.link || item.metadata);
                return (
                  <div
                    key={item.id}
                    onClick={() => handleItemClick(item)}
                    className={`px-4 py-3.5 transition flex items-start gap-3 ${
                      !item.isRead ? 'bg-[#F2412C]/[0.04]' : 'bg-white'
                    } ${isClickable ? 'hover:bg-[#F8F9FA] cursor-pointer' : ''}`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${bgClass}`}
                    >
                      <TypeIcon className="w-4 h-4" />
                    </div>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={`text-xs leading-snug ${
                            item.isRead ? 'font-bold text-[#2B2D33]' : 'font-black text-[#2B2D33]'
                          }`}
                        >
                          {item.title}
                        </p>
                        {!item.isRead && (
                          <span
                            className="w-2 h-2 rounded-full bg-[#F2412C] shrink-0 mt-1"
                            title="Sin leer"
                          />
                        )}
                      </div>

                      <p className="text-[11px] text-[#555861] leading-relaxed break-words">
                        {item.message}
                      </p>

                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <span className="text-[10px] font-semibold text-[#9EA3AC]">
                          {formatRelativeTime(item.createdAt)}
                        </span>

                        {!item.isRead && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMarkAsRead(item);
                            }}
                            disabled={markingId === item.id}
                            className="inline-flex items-center gap-1 text-[10px] font-bold text-[#F2412C] hover:text-[#D93522] px-2 py-0.5 rounded-md hover:bg-[#F2412C]/10 transition cursor-pointer disabled:opacity-50"
                          >
                            {markingId === item.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Check className="w-3 h-3" />
                            )}
                            <span>Marcar como leída</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
