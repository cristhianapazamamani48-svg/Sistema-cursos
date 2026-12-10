import React, { useEffect, useState, useCallback } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Compass,
  Sparkles,
  X,
} from 'lucide-react';

export type TourRoleKey = 'estudiante' | 'docente' | 'admin';

export interface TourStep {
  id: string;
  target: string;
  mobileFallbackTarget?: string;
  badge: string;
  title: string;
  description: string;
}

export function normalizeTourRole(role?: string | null): TourRoleKey {
  const r = (role || '').toLowerCase();
  if (r === 'admin' || r === 'superadmin') return 'admin';
  if (r === 'docente' || r === 'teacher') return 'docente';
  return 'estudiante';
}

function getTourStorageKey(userId: number, role: string): string {
  return `educasuite_tour_seen_${userId}_${normalizeTourRole(role)}`;
}

export function hasSeenTour(userId: number, role: string): boolean {
  try {
    return localStorage.getItem(getTourStorageKey(userId, role)) === '1';
  } catch {
    return false;
  }
}

export function markTourSeen(userId: number, role: string): void {
  try {
    localStorage.setItem(getTourStorageKey(userId, role), '1');
  } catch {
    // Ignorar si localStorage no está disponible
  }
}

const ROLE_TOURS: Record<TourRoleKey, TourStep[]> = {
  estudiante: [
    {
      id: 'student-menu',
      target: '[data-tour="sidebar-nav"]',
      mobileFallbackTarget: '[data-tour="mobile-menu-btn"]',
      badge: 'Menú Principal',
      title: 'Tu navegación de aprendizaje',
      description:
        'Desde este menú accedes en segundos a tu Inicio, el Catálogo de cursos, Mis cursos, tus Certificados oficiales y el historial de Pagos.',
    },
    {
      id: 'student-panel',
      target: '[data-tour="student-home-hero"]',
      badge: 'Panel Principal',
      title: 'Bienvenido a tu Aula Virtual',
      description:
        'Esta vista reúne tu estado formativo actual, los cursos en los que estás inscrito y lo que necesitas completar para certificarte.',
    },
    {
      id: 'student-action',
      target: '[data-tour="student-primary-action"]',
      badge: 'Acción Principal',
      title: 'Continúa donde lo dejaste',
      description:
        'Con un solo clic retomas la última lección que estabas viendo (o exploras el catálogo si aún no te inscribes en ningún curso).',
    },
    {
      id: 'student-progress',
      target: '[data-tour="student-progress-panel"]',
      badge: 'Progreso y Tareas',
      title: 'Controla tu avance y entregas',
      description:
        'Aquí ves tu porcentaje de avance por curso, el acceso directo al aula y las próximas actividades prácticas pendientes.',
    },
    {
      id: 'student-profile',
      target: '[data-tour="sidebar-profile"]',
      mobileFallbackTarget: '[data-tour="mobile-menu-btn"]',
      badge: 'Perfil y Guía',
      title: 'Tu cuenta y repetir la guía',
      description:
        'En Mi Perfil puedes actualizar tus datos personales, cambiar tu contraseña y repetir este recorrido cuando quieras con el botón «Ver guía».',
    },
  ],
  docente: [
    {
      id: 'teacher-menu',
      target: '[data-tour="sidebar-nav"]',
      mobileFallbackTarget: '[data-tour="mobile-menu-btn"]',
      badge: 'Menú Docente',
      title: 'Navegación académica',
      description:
        'Alterna fácilmente entre tu Panel de Inicio, la gestión completa de tus Cursos creados y el asistente para publicar nuevos programas.',
    },
    {
      id: 'teacher-kpis',
      target: '[data-tour="teacher-kpis"]',
      badge: 'Resumen Docente',
      title: 'Métricas de tus cursos',
      description:
        'Visualiza cuántos cursos tienes creados, cuáles están publicados, cuántos siguen en borrador y el total de estudiantes inscritos.',
    },
    {
      id: 'teacher-action',
      target: '[data-tour="teacher-primary-action"]',
      badge: 'Acción Principal',
      title: 'Crea un nuevo curso en 3 pasos',
      description:
        'Usa este botón para definir título, precio en Bs. o acceso gratuito y portada con vista previa antes de armar módulos y lecciones.',
    },
    {
      id: 'teacher-grading',
      target: '[data-tour="teacher-pending-grading"]',
      badge: 'Seguimiento',
      title: 'Entregas por calificar',
      description:
        'Revisa rápidamente qué estudiantes enviaron tareas prácticas para entrar a calificar y dejar retroalimentación.',
    },
    {
      id: 'teacher-profile',
      target: '[data-tour="sidebar-profile"]',
      mobileFallbackTarget: '[data-tour="mobile-menu-btn"]',
      badge: 'Perfil y Guía',
      title: 'Configura tu perfil y repite la guía',
      description:
        'En Mi Perfil actualizas tu biografía y credenciales; además encontrarás el botón «Ver guía» para repasar este recorrido.',
    },
  ],
  admin: [
    {
      id: 'admin-menu',
      target: '[data-tour="sidebar-nav"]',
      mobileFallbackTarget: '[data-tour="mobile-menu-btn"]',
      badge: 'Menú Ejecutivo',
      title: 'Control central de EducaSuite 360',
      description:
        'Desde la barra lateral accedes al Inicio ejecutivo, Cola de Pagos, Revisión de Videos, Usuarios y Administración de Cursos.',
    },
    {
      id: 'admin-kpis',
      target: '[data-tour="admin-kpis"]',
      badge: 'Panel Principal',
      title: 'Pagos, ingresos y estudiantes',
      description:
        'Monitorea en tiempo real las órdenes pendientes de aprobación, los ingresos confirmados del mes en Bs. y el total de estudiantes activos.',
    },
    {
      id: 'admin-action',
      target: '[data-tour="admin-primary-action"]',
      badge: 'Acción Principal',
      title: 'Valida pagos y habilita accesos',
      description:
        'Ingresa directamente a la cola de pagos para revisar comprobantes bancarios, aprobar inscripciones o gestionar cursos del sistema.',
    },
    {
      id: 'admin-analytics',
      target: '[data-tour="admin-analytics"]',
      badge: 'Analítica',
      title: 'Inscripciones semanales y top cursos',
      description:
        'Observa la tendencia de inscripciones de las últimas 6 semanas y el ranking de los cursos con mayor demanda y recaudación.',
    },
    {
      id: 'admin-profile',
      target: '[data-tour="sidebar-profile"]',
      mobileFallbackTarget: '[data-tour="mobile-menu-btn"]',
      badge: 'Perfil y Guía',
      title: 'Tu cuenta administrativa',
      description:
        'En Mi Perfil gestionas tus datos de administrador y tienes disponible el botón «Ver guía» por si deseas volver a ver este tour.',
    },
  ],
};

interface GuidedTourProps {
  isOpen: boolean;
  role: string;
  onComplete: () => void;
  onSkip: () => void;
}

interface HighlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

/**
 * Recorrido guiado ligero por rol con spotlight CSS puro (sin librerías externas).
 */
export default function GuidedTour({
  isOpen,
  role,
  onComplete,
  onSkip,
}: GuidedTourProps) {
  const roleKey = normalizeTourRole(role);
  const steps = ROLE_TOURS[roleKey];

  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<HighlightRect | null>(null);

  const currentStep = steps[stepIndex] || steps[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === steps.length - 1;

  // Reiniciar al paso 1 cada vez que se abre el recorrido
  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
    }
  }, [isOpen, roleKey]);

  const measureTarget = useCallback(
    (scrollIntoView = false) => {
      if (!isOpen || !currentStep) return;

      const findVisible = (selector?: string): HTMLElement | null => {
        if (!selector) return null;
        const el = document.querySelector(selector) as HTMLElement | null;
        if (!el) return null;
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) return el;
        return null;
      };

      const el =
        findVisible(currentStep.target) ||
        findVisible(currentStep.mobileFallbackTarget);

      if (!el) {
        setTargetRect(null);
        return;
      }

      if (scrollIntoView) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      }

      const rect = el.getBoundingClientRect();
      const pad = 8;
      setTargetRect({
        top: Math.max(rect.top - pad, 6),
        left: Math.max(rect.left - pad, 6),
        width: rect.width + pad * 2,
        height: rect.height + pad * 2,
      });
    },
    [isOpen, currentStep],
  );

  // Medir al cambiar de paso y cuando redimensiona/scrollea la ventana
  useEffect(() => {
    if (!isOpen) return;

    const timer = window.setTimeout(() => measureTarget(true), 80);
    const timerAfterScroll = window.setTimeout(() => measureTarget(false), 380);

    const handleReposition = () => measureTarget(false);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(timerAfterScroll);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, stepIndex, measureTarget]);

  // Navegación por teclado (Escape / Flechas)
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onSkip();
      } else if (e.key === 'ArrowRight') {
        if (isLast) onComplete();
        else setStepIndex((prev) => Math.min(prev + 1, steps.length - 1));
      } else if (e.key === 'ArrowLeft' && !isFirst) {
        setStepIndex((prev) => Math.max(prev - 1, 0));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isFirst, isLast, steps.length, onComplete, onSkip]);

  if (!isOpen || !currentStep) return null;

  // Calcular posición del popover para que nunca se salga del viewport
  const getTooltipStyle = (): React.CSSProperties => {
    if (typeof window === 'undefined' || !targetRect) {
      return {
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
      };
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cardWidth = Math.min(360, vw - 24);
    const estimatedCardHeight = 250;

    // En móvil pequeño, anclar cómodamente en la parte inferior o superior según donde esté el target
    if (vw < 640) {
      const targetInBottomHalf = targetRect.top + targetRect.height / 2 > vh * 0.55;
      return {
        left: '50%',
        transform: 'translateX(-50%)',
        width: `${cardWidth}px`,
        ...(targetInBottomHalf ? { top: '16px' } : { bottom: '16px' }),
      };
    }

    // Si hay espacio suficiente a la derecha (ej. resaltando el sidebar)
    const spaceRight = vw - (targetRect.left + targetRect.width);
    if (targetRect.width < 320 && spaceRight >= cardWidth + 24) {
      const top = Math.min(
        Math.max(targetRect.top, 16),
        vh - estimatedCardHeight - 16,
      );
      return {
        top: `${top}px`,
        left: `${targetRect.left + targetRect.width + 16}px`,
        width: `${cardWidth}px`,
      };
    }

    // Si hay espacio abajo
    const spaceBelow = vh - (targetRect.top + targetRect.height);
    const clampedLeft = Math.min(
      Math.max(targetRect.left, 16),
      vw - cardWidth - 16,
    );

    if (spaceBelow >= estimatedCardHeight + 20) {
      return {
        top: `${targetRect.top + targetRect.height + 14}px`,
        left: `${clampedLeft}px`,
        width: `${cardWidth}px`,
      };
    }

    // Si hay espacio arriba
    if (targetRect.top >= estimatedCardHeight + 20) {
      return {
        bottom: `${vh - targetRect.top + 14}px`,
        left: `${clampedLeft}px`,
        width: `${cardWidth}px`,
      };
    }

    // Fallback centrado
    return {
      top: '50%',
      left: '50%',
      transform: 'translate(-50%, -50%)',
      width: `${cardWidth}px`,
    };
  };

  return (
    <div
      className="fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-label={`Recorrido guiado: ${currentStep.title}`}
    >
      {/* Fondo oscurecido cuando no hay elemento visible para spotlight */}
      {!targetRect && (
        <div
          className="fixed inset-0 bg-[#111318]/75 backdrop-blur-[2px]"
          onClick={onSkip}
        />
      )}

      {/* Spotlight alrededor del elemento resaltado */}
      {targetRect && (
        <>
          <div
            className="fixed inset-0"
            onClick={onSkip}
            aria-hidden="true"
          />
          <div
            className="fixed rounded-2xl pointer-events-none transition-all duration-300 ease-out ring-4 ring-[#F2412C] ring-offset-2 ring-offset-transparent"
            style={{
              top: `${targetRect.top}px`,
              left: `${targetRect.left}px`,
              width: `${targetRect.width}px`,
              height: `${targetRect.height}px`,
              boxShadow: '0 0 0 9999px rgba(17, 19, 24, 0.72)',
            }}
          />
        </>
      )}

      {/* Tarjeta de explicación flotante */}
      <div
        className="fixed z-10 bg-white border border-[#D1D5DB] rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4 text-[#2B2D33] animate-fade-in"
        style={getTooltipStyle()}
      >
        {/* Cabecera del paso */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#F2412C]/10 text-[#F2412C] border border-[#F2412C]/20">
              <Compass className="w-3 h-3" />
              {currentStep.badge}
            </span>
            <span className="text-[11px] font-extrabold text-[#555861]">
              Paso {stepIndex + 1} de {steps.length}
            </span>
          </div>

          <button
            type="button"
            onClick={onSkip}
            className="p-1.5 rounded-xl text-[#9EA3AC] hover:text-[#2B2D33] hover:bg-[#F8F9FA] transition cursor-pointer shrink-0"
            title="Omitir recorrido"
            aria-label="Omitir recorrido"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Texto del paso */}
        <div className="space-y-1.5">
          <h3 className="text-base font-black text-[#2B2D33] leading-snug">
            {currentStep.title}
          </h3>
          <p className="text-xs text-[#555861] leading-relaxed">
            {currentStep.description}
          </p>
        </div>

        {/* Indicadores de progreso */}
        <div className="flex items-center gap-1.5 pt-1">
          {steps.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStepIndex(idx)}
              aria-label={`Ir al paso ${idx + 1}`}
              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                idx === stepIndex
                  ? 'w-6 bg-[#F2412C]'
                  : idx < stepIndex
                  ? 'w-2.5 bg-emerald-500'
                  : 'w-2 bg-[#D1D5DB]'
              }`}
            />
          ))}
        </div>

        {/* Botones Omitir / Anterior / Siguiente */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E4E6EA]">
          <button
            type="button"
            onClick={onSkip}
            className="text-xs font-bold text-[#636870] hover:text-[#2B2D33] px-2.5 py-1.5 rounded-lg hover:bg-[#F8F9FA] transition cursor-pointer"
          >
            Omitir
          </button>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={() => setStepIndex((prev) => Math.max(prev - 1, 0))}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#F8F9FA] hover:bg-slate-200 text-[#2B2D33] text-xs font-bold border border-[#D1D5DB] transition cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Anterior</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  onComplete();
                } else {
                  setStepIndex((prev) => Math.min(prev + 1, steps.length - 1));
                }
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F2412C] hover:bg-[#D93522] text-white text-xs font-black shadow-md shadow-[#F2412C]/25 transition cursor-pointer"
            >
              {isLast ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Finalizar</span>
                </>
              ) : (
                <>
                  <span>Siguiente</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
