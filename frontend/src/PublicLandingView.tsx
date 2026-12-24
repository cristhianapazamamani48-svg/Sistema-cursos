import React, { useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Clock,
  GraduationCap,
  HelpCircle,
  Layers,
  LogIn,
  Menu,
  PlayCircle,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
  UserPlus,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { CourseSummary } from './CourseCatalogView';
import LoadingSkeleton from './LoadingSkeleton';
import EmptyState from './EmptyState';
import ErrorState from './ErrorState';

interface PublicHeaderProps {
  activeTab: 'landing' | 'catalog' | 'course-detail';
  onNavigate: (tab: 'landing' | 'catalog') => void;
  onOpenLogin: () => void;
  onOpenRegister: () => void;
  onOpenVerify: (code?: string) => void;
}

/**
 * Encabezado público reutilizable para visitantes sin sesión iniciada.
 */
export function PublicHeader({
  activeTab,
  onNavigate,
  onOpenLogin,
  onOpenRegister,
  onOpenVerify,
}: PublicHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const scrollToSection = (sectionId: string) => {
    setMobileOpen(false);
    if (activeTab !== 'landing') {
      onNavigate('landing');
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 80);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-[#2B2D33]/95 backdrop-blur-md border-b border-[#363940] text-white shadow-md">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        {/* Marca */}
        <button
          type="button"
          onClick={() => {
            onNavigate('landing');
            setMobileOpen(false);
          }}
          className="flex items-center gap-2.5 text-left cursor-pointer group shrink-0"
        >
          <div className="w-9 h-9 rounded-xl bg-[#F2412C] flex items-center justify-center text-white shadow-md shadow-[#F2412C]/25 group-hover:scale-105 transition">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <span className="font-black text-base tracking-tight text-white block leading-none">
              EducaSuite 360
            </span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#9EA3AC] hidden sm:block mt-0.5">
              Formación Digital Certificada
            </span>
          </div>
        </button>

        {/* Navegación Desktop */}
        <nav className="hidden md:flex items-center gap-1">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'landing'
                ? 'bg-[#363940] text-white'
                : 'text-[#E4E6EA]/80 hover:text-white hover:bg-[#363940]/60'
            }`}
          >
            Inicio
          </button>
          <button
            type="button"
            onClick={() => onNavigate('catalog')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'catalog' || activeTab === 'course-detail'
                ? 'bg-[#363940] text-white'
                : 'text-[#E4E6EA]/80 hover:text-white hover:bg-[#363940]/60'
            }`}
          >
            Catálogo de Cursos
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('como-funciona')}
            className="px-3.5 py-2 rounded-xl text-xs font-bold text-[#E4E6EA]/80 hover:text-white hover:bg-[#363940]/60 transition cursor-pointer"
          >
            Cómo funciona
          </button>
          <button
            type="button"
            onClick={() => onOpenVerify()}
            className="px-3.5 py-2 rounded-xl text-xs font-bold text-[#E4E6EA]/80 hover:text-white hover:bg-[#363940]/60 transition cursor-pointer inline-flex items-center gap-1.5"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Verificar Certificado</span>
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('faq')}
            className="px-3.5 py-2 rounded-xl text-xs font-bold text-[#E4E6EA]/80 hover:text-white hover:bg-[#363940]/60 transition cursor-pointer"
          >
            Preguntas frecuentes
          </button>
        </nav>

        {/* Botones Iniciar Sesión / Registrarse (Desktop) */}
        <div className="hidden md:flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenLogin}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#363940] hover:bg-[#40444B] text-white text-xs font-bold border border-white/10 transition cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Iniciar sesión</span>
          </button>
          <button
            type="button"
            onClick={onOpenRegister}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F2412C] hover:bg-[#D93522] text-white text-xs font-black shadow-md shadow-[#F2412C]/25 transition cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Registrarse</span>
          </button>
        </div>

        {/* Acciones Móvil */}
        <div className="flex md:hidden items-center gap-2">
          <button
            type="button"
            onClick={onOpenLogin}
            className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#F2412C] hover:bg-[#D93522] text-white text-xs font-bold transition cursor-pointer"
          >
            Ingresar
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#363940] hover:bg-[#40444B] text-white transition cursor-pointer"
            aria-label={mobileOpen ? 'Cerrar menú' : 'Abrir menú'}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Drawer Móvil */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#363940] bg-[#23252A] px-4 py-4 space-y-2 animate-fade-in">
          <button
            type="button"
            onClick={() => {
              onNavigate('landing');
              setMobileOpen(false);
            }}
            className={`w-full min-h-[44px] text-left px-3.5 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'landing' ? 'bg-[#363940] text-white' : 'text-[#E4E6EA]'
            }`}
          >
            Inicio
          </button>
          <button
            type="button"
            onClick={() => {
              onNavigate('catalog');
              setMobileOpen(false);
            }}
            className={`w-full min-h-[44px] text-left px-3.5 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              activeTab === 'catalog' ? 'bg-[#363940] text-white' : 'text-[#E4E6EA]'
            }`}
          >
            Catálogo de Cursos
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('como-funciona')}
            className="w-full min-h-[44px] text-left px-3.5 py-2.5 rounded-xl text-xs font-bold text-[#E4E6EA] hover:bg-[#363940] transition cursor-pointer"
          >
            Cómo funciona
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onOpenVerify();
            }}
            className="w-full min-h-[44px] text-left px-3.5 py-2.5 rounded-xl text-xs font-bold text-emerald-300 hover:bg-[#363940] transition cursor-pointer flex items-center gap-2"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Verificar Certificado</span>
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('faq')}
            className="w-full min-h-[44px] text-left px-3.5 py-2.5 rounded-xl text-xs font-bold text-[#E4E6EA] hover:bg-[#363940] transition cursor-pointer"
          >
            Preguntas frecuentes
          </button>

          <div className="pt-2 border-t border-[#363940] grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenLogin();
              }}
              className="min-h-[44px] py-2.5 rounded-xl bg-[#363940] text-white text-xs font-bold text-center cursor-pointer"
            >
              Iniciar sesión
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onOpenRegister();
              }}
              className="min-h-[44px] py-2.5 rounded-xl bg-[#F2412C] text-white text-xs font-black text-center cursor-pointer"
            >
              Registrarse
            </button>
          </div>
        </div>
      )}
    </header>
  );
}

/**
 * Pie de página público compartido para visitantes sin sesión.
 */
export function PublicFooter({
  onNavigate,
  onOpenLogin,
  onOpenRegister,
  onOpenVerify,
  onNavigateLegal,
}: {
  onNavigate: (tab: 'landing' | 'catalog') => void;
  onOpenLogin: () => void;
  onOpenRegister: () => void;
  onOpenVerify: (code?: string) => void;
  onNavigateLegal?: (doc: 'terminos' | 'privacidad' | 'reembolsos') => void;
}) {
  return (
    <footer className="bg-[#2B2D33] border-t border-[#363940] text-[#E4E6EA] mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-8 border-b border-[#363940]">
          {/* Identidad */}
          <div className="md:col-span-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#F2412C] flex items-center justify-center text-white">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div>
                <span className="font-black text-base text-white block leading-none">
                  EducaSuite 360
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#9EA3AC]">
                  Plataforma de Formación Virtual
                </span>
              </div>
            </div>
            <p className="text-xs text-[#9EA3AC] leading-relaxed max-w-sm">
              Impulsamos el crecimiento profesional en negocios, finanzas, liderazgo y tecnología con aprendizaje guiado, seguimiento real y certificación digital verificable.
            </p>
          </div>

          {/* Plataforma */}
          <div className="md:col-span-3 space-y-2.5">
            <h4 className="text-xs font-black uppercase tracking-wider text-white">Explorar</h4>
            <ul className="space-y-2 text-xs text-[#9EA3AC]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('landing')}
                  className="hover:text-white transition cursor-pointer"
                >
                  Página principal
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate('catalog')}
                  className="hover:text-white transition cursor-pointer"
                >
                  Catálogo de cursos
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenVerify()}
                  className="hover:text-emerald-400 transition cursor-pointer"
                >
                  Validar un certificado
                </button>
              </li>
            </ul>
          </div>

          {/* Acceso */}
          <div className="md:col-span-4 space-y-2.5">
            <h4 className="text-xs font-black uppercase tracking-wider text-white">Comienza hoy</h4>
            <p className="text-xs text-[#9EA3AC]">
              Regístrate gratis para acceder a cursos libres, guardar tu avance y obtener tu diploma oficial.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={onOpenLogin}
                className="px-3.5 py-2 rounded-xl bg-[#363940] hover:bg-[#40444B] text-white text-xs font-bold transition cursor-pointer"
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                onClick={onOpenRegister}
                className="px-3.5 py-2 rounded-xl bg-[#F2412C] hover:bg-[#D93522] text-white text-xs font-black transition cursor-pointer"
              >
                Crear cuenta
              </button>
            </div>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-[#9EA3AC]">
          <span>© {new Date().getFullYear()} EducaSuite 360. Todos los derechos reservados.</span>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <a
              href="/terminos"
              onClick={(e) => {
                if (onNavigateLegal) {
                  e.preventDefault();
                  onNavigateLegal('terminos');
                }
              }}
              className="hover:text-white underline transition"
            >
              Términos y condiciones
            </a>
            <a
              href="/privacidad"
              onClick={(e) => {
                if (onNavigateLegal) {
                  e.preventDefault();
                  onNavigateLegal('privacidad');
                }
              }}
              className="hover:text-white underline transition"
            >
              Política de privacidad
            </a>
            <a
              href="/reembolsos"
              onClick={(e) => {
                if (onNavigateLegal) {
                  e.preventDefault();
                  onNavigateLegal('reembolsos');
                }
              }}
              className="hover:text-white underline transition"
            >
              Política de reembolsos
            </a>
          </div>
          <span className="font-mono">Acreditación digital con código único y QR verificable</span>
        </div>
      </div>
    </footer>
  );
}

interface PublicLandingViewProps {
  courses: CourseSummary[];
  isLoadingCourses: boolean;
  coursesError?: string | null;
  onRetryCourses?: () => void;
  onGoCatalog: () => void;
  onViewCourse: (slug: string) => void;
  onEnrollOrBuy: (courseId: number, price: string) => void;
  onOpenLogin: () => void;
  onOpenRegister: () => void;
  onOpenVerify: (code?: string) => void;
}

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Elige tu curso e inscríbete',
    description:
      'Explora el catálogo por categoría o precio. Accede de forma inmediata a los cursos gratuitos o registra tu comprobante de pago en Bs. para cursos especializados.',
    icon: BookOpen,
  },
  {
    step: '02',
    title: 'Aprende a tu ritmo y evalúa tu avance',
    description:
      'Completa módulos paso a paso con clases en video, material de estudio, actividades prácticas, foros con docentes y evaluaciones interactivas.',
    icon: Layers,
  },
  {
    step: '03',
    title: 'Recibe tu certificado verificable',
    description:
      'Al completar el 100% del programa académico, genera tu diploma en formato A4 horizontal con firma institucional, código único y QR público.',
    icon: Award,
  },
];

const FAQ_ITEMS = [
  {
    question: '¿Cómo funciona la inscripción a cursos gratuitos y de pago?',
    answer:
      'Los cursos gratuitos se activan con un solo clic apenas creas tu cuenta. Para cursos de pago en Bolivianos (Bs.), generas una orden de compra, realizas la transferencia y subes tu comprobante para validación rápida desde administración.',
  },
  {
    question: '¿Qué necesito cumplir para obtener mi certificado oficial?',
    answer:
      'Debes completar todas las lecciones del temario alcanzando el porcentaje mínimo de visualización requerido por cada curso (por lo general 85%) y aprobar las actividades o evaluaciones configuradas.',
  },
  {
    question: '¿Cómo puede un empleador verificar la autenticidad de mi certificado?',
    answer:
      'Cada diploma incluye un código único alfanumérico y un código QR que dirige al Registro Oficial de Acreditación Digital de EducaSuite 360, permitiendo comprobar estudiante, curso, carga horaria y fecha al instante sin iniciar sesión.',
  },
  {
    question: '¿Puedo estudiar desde mi teléfono o en distintos horarios?',
    answer:
      'Sí. Toda la plataforma es 100% adaptable a móviles, tablets y computadoras, y guarda automáticamente el punto exacto donde dejaste cada lección para que continúes cuando quieras.',
  },
  {
    question: '¿Qué incluyen las unidades de aprendizaje?',
    answer:
      'Cada lección puede integrar reproductor de video con control de asistencia, guía de estudio, recursos descargables complementarios, actividades prácticas con retroalimentación docente, foro de consultas y cuestionarios.',
  },
];

/**
 * Página de inicio pública (sin sesión iniciada) para EducaSuite 360.
 */
export default function PublicLandingView({
  courses,
  isLoadingCourses,
  coursesError,
  onRetryCourses,
  onGoCatalog,
  onViewCourse,
  onEnrollOrBuy,
  onOpenLogin,
  onOpenRegister,
  onOpenVerify,
}: PublicLandingViewProps) {
  const [verifyInput, setVerifyInput] = useState('');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  // Destacados del catálogo real (hasta 3 cursos para una grilla equilibrada)
  const featuredCourses = courses.slice(0, 3);

  const estimateDuration = (lessonsCount: number = 9) => {
    const mins = lessonsCount * 35;
    const hours = Math.floor(mins / 60);
    const remMins = mins % 60;
    return hours > 0 ? `${hours}h ${remMins}m` : `${remMins}m`;
  };

  const handleQuickVerify = (e: React.FormEvent) => {
    e.preventDefault();
    onOpenVerify(verifyInput.trim() || undefined);
  };

  return (
    <div className="space-y-16 sm:space-y-20 pb-16 animate-fade-in">
      {/* =================================================================== */}
      {/* 1. PROPUESTA DE VALOR (HERO)                                        */}
      {/* =================================================================== */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#2B2D33] via-[#23252A] to-[#1A1C20] text-white border-b border-[#363940]">
        <div className="absolute -right-24 -top-24 w-96 h-96 rounded-full bg-[#F2412C]/15 blur-3xl pointer-events-none" />
        <div className="absolute -left-24 bottom-0 w-72 h-72 rounded-full bg-amber-500/10 blur-3xl pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Texto de propuesta de valor */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#F2412C]/15 border border-[#F2412C]/40 text-[#FAA99F] text-xs font-black uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5 text-[#F2412C]" />
                <span>Educación Digital con Acreditación Real</span>
              </div>

              <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-[1.1] text-white">
                Domina habilidades de alto impacto y certifica tu conocimiento{' '}
                <span className="text-[#F2412C]">paso a paso</span>
              </h1>

              <p className="text-sm sm:text-base text-[#E4E6EA]/80 leading-relaxed max-w-2xl">
                Aprende con programas estructurados en estrategia, finanzas, liderazgo y gestión.
                Sigue tu avance real lección a lección, entrega actividades prácticas y obtén diplomas con código QR verificable públicamente.
              </p>

              {/* CTAs */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onGoCatalog}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-[#F2412C] hover:bg-[#D93522] text-white text-sm font-black shadow-lg shadow-[#F2412C]/30 transition hover:-translate-y-0.5 cursor-pointer"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Explorar Catálogo</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={onOpenRegister}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-[#363940] hover:bg-[#40444B] text-white text-sm font-bold border border-white/15 transition cursor-pointer"
                >
                  <UserPlus className="w-4 h-4 text-[#F2412C]" />
                  <span>Registrarse Gratis</span>
                </button>
              </div>

              {/* Puntos clave de confianza */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-white/10 text-xs text-[#E4E6EA]">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Cursos gratis y en Bs.</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Avance verificado por video</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Diploma A4 con QR público</span>
                </div>
              </div>
            </div>

            {/* Tarjeta visual de muestra del aula y certificación */}
            <div className="lg:col-span-5">
              <div className="bg-white text-[#2B2D33] rounded-3xl p-6 shadow-2xl border border-[#D1D5DB] space-y-5">
                <div className="flex items-center justify-between border-b border-[#E4E6EA] pb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-[#2B2D33] text-white flex items-center justify-center font-black text-sm border border-[#F2412C]">
                      E<span className="text-[#F2412C]">360</span>
                    </div>
                    <div>
                      <p className="text-xs font-black text-[#2B2D33]">Ruta de Certificación</p>
                      <p className="text-[11px] text-[#555861]">Seguimiento real en tu aula virtual</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-black uppercase px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                    100% Online
                  </span>
                </div>

                {/* Progreso simulado ilustrativo */}
                <div className="space-y-2.5 bg-[#F8F9FA] p-4 rounded-2xl border border-[#E4E6EA]">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-[#2B2D33]">Avance del Programa</span>
                    <span className="font-black text-emerald-600">100% Completado</span>
                  </div>
                  <div className="w-full h-2.5 bg-[#E4E6EA] rounded-full overflow-hidden">
                    <div className="h-full w-full bg-gradient-to-r from-[#F2412C] to-emerald-500 rounded-full" />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#555861]">
                    <span>Módulos, tareas y evaluación</span>
                    <span className="font-bold text-[#2B2D33]">Aprobado ✓</span>
                  </div>
                </div>

                {/* Preview mini certificado */}
                <div className="rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                      <Award className="w-6 h-6" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-black text-[#2B2D33] truncate">
                        Certificado Oficial Emitido
                      </p>
                      <p className="text-[11px] text-[#555861] font-mono">
                        Código: EDU-STRAT-2026-001
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenVerify('EDU-STRAT-2026-001')}
                    className="px-3 py-1.5 rounded-xl bg-[#2B2D33] hover:bg-black text-white text-[11px] font-bold transition cursor-pointer shrink-0"
                  >
                    Validar demo
                  </button>
                </div>

                <div className="flex items-center justify-between text-xs pt-1">
                  <span className="text-[#555861]">¿Ya tienes cuenta?</span>
                  <button
                    type="button"
                    onClick={onOpenLogin}
                    className="font-black text-[#F2412C] hover:underline cursor-pointer inline-flex items-center gap-1"
                  >
                    <span>Ingresar al aula</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 2. CURSOS DESTACADOS (DEL CATÁLOGO REAL)                            */}
      {/* =================================================================== */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#F2412C] bg-[#F2412C]/10 px-3 py-1 rounded-full border border-[#F2412C]/20">
              <Sparkles className="w-3.5 h-3.5" /> Programas Destacados
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-[#2B2D33] tracking-tight">
              Cursos listos para impulsar tu carrera
            </h2>
            <p className="text-xs sm:text-sm text-[#555861]">
              Una selección de nuestro catálogo activo. Explora el temario completo antes de inscribirte.
            </p>
          </div>

          <button
            type="button"
            onClick={onGoCatalog}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-[#2B2D33] text-xs font-black border border-[#D1D5DB] shadow-xs transition cursor-pointer self-start sm:self-auto shrink-0"
          >
            <span>Ver catálogo completo ({courses.length})</span>
            <ArrowRight className="w-4 h-4 text-[#F2412C]" />
          </button>
        </div>

        {isLoadingCourses ? (
          <LoadingSkeleton variant="cards" count={3} />
        ) : coursesError ? (
          <ErrorState
            compact
            title="No pudimos cargar los cursos destacados"
            message={coursesError}
            onRetry={onRetryCourses || onGoCatalog}
          />
        ) : featuredCourses.length === 0 ? (
          <EmptyState
            compact
            icon={<BookOpen className="w-7 h-7" />}
            title="Próximamente nuevos cursos disponibles"
            description="Estamos preparando nuevos programas académicos en el catálogo."
            action={{
              label: 'Ir al Catálogo',
              icon: <ArrowRight className="w-4 h-4" />,
              onClick: onGoCatalog,
            }}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {featuredCourses.map((c) => {
              const isFree = Number(c.price) === 0;
              const duration = estimateDuration(c.lessonsCount || 9);

              return (
                <div
                  key={c.id}
                  className="group bg-white border border-[#D1D5DB] hover:border-[#F2412C]/60 rounded-3xl overflow-hidden shadow-xs hover:shadow-xl hover:-translate-y-1 transition-all duration-300 flex flex-col justify-between"
                >
                  <div>
                    <div className="relative h-48 w-full bg-[#2B2D33] overflow-hidden">
                      {c.thumbnailUrl ? (
                        <img
                          src={c.thumbnailUrl}
                          alt={c.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                          onError={(e) => {
                            (e.target as HTMLElement).style.display = 'none';
                          }}
                        />
                      ) : (
                        <div className="w-full h-full bg-[#2B2D33] flex flex-col items-center justify-center p-6 text-center">
                          <BookOpen className="w-10 h-10 text-white/50 mb-2" />
                          <span className="text-xs font-bold text-[#E4E6EA]">{c.slug}</span>
                        </div>
                      )}

                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/25 pointer-events-none" />

                      <div className="absolute top-3 left-3">
                        <span className="text-[10px] font-black uppercase tracking-wider bg-white/95 text-[#2B2D33] px-2.5 py-1 rounded-lg shadow-sm">
                          {c.category || 'Negocios'}
                        </span>
                      </div>

                      <div className="absolute top-3 right-3">
                        <span
                          className={`text-xs font-black px-3 py-1 rounded-xl shadow-md ${
                            isFree ? 'bg-emerald-600 text-white' : 'bg-[#F2412C] text-white'
                          }`}
                        >
                          {isFree ? 'Gratis' : `${c.price} ${c.currency}`}
                        </span>
                      </div>

                      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-[11px] font-bold text-white">
                        <span className="flex items-center gap-1.5 bg-black/45 px-2.5 py-0.5 rounded-md">
                          <PlayCircle className="w-3.5 h-3.5" />
                          {c.lessonsCount ?? 0} lecciones
                        </span>
                        <span className="flex items-center gap-1.5 bg-black/45 px-2.5 py-0.5 rounded-md">
                          <Clock className="w-3.5 h-3.5" />
                          {duration}
                        </span>
                      </div>
                    </div>

                    <div className="p-5 space-y-2.5">
                      <div className="flex items-center gap-2 text-xs text-[#555861] pb-2 border-b border-[#E4E6EA]">
                        <UserIcon className="w-3.5 h-3.5 text-[#F2412C] shrink-0" />
                        <span className="font-bold text-[#2B2D33] truncate">
                          {c.teacherName || 'Docente Certificado'}
                        </span>
                      </div>
                      <h3 className="text-base font-black text-[#2B2D33] group-hover:text-[#F2412C] transition line-clamp-2 leading-snug">
                        {c.title}
                      </h3>
                      <p className="text-xs text-[#555861] line-clamp-2 leading-relaxed">
                        {c.description || 'Programa práctico con acompañamiento docente y certificación verificable.'}
                      </p>
                    </div>
                  </div>

                  <div className="p-5 pt-0">
                    <div className="pt-3 border-t border-[#E4E6EA] flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => onViewCourse(c.slug)}
                        className="flex-1 bg-white hover:bg-slate-50 text-[#2B2D33] border border-[#D1D5DB] text-xs font-bold py-2.5 px-3 rounded-xl transition cursor-pointer"
                      >
                        Ver Temario
                      </button>
                      <button
                        type="button"
                        onClick={() => onEnrollOrBuy(c.id, c.price)}
                        className="flex-1 bg-[#F2412C] hover:bg-[#D93522] text-white text-xs font-bold py-2.5 px-3 rounded-xl transition shadow-sm shadow-[#F2412C]/20 cursor-pointer"
                      >
                        {isFree ? 'Inscribirme' : 'Comprar'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* =================================================================== */}
      {/* 3. CÓMO FUNCIONA (3 PASOS)                                          */}
      {/* =================================================================== */}
      <section id="como-funciona" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 scroll-mt-24">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#2B2D33] bg-white px-3 py-1 rounded-full border border-[#D1D5DB]">
            Proceso Simple
          </span>
          <h2 className="text-2xl sm:text-3xl font-black text-[#2B2D33] tracking-tight">
            ¿Cómo funciona EducaSuite 360?
          </h2>
          <p className="text-xs sm:text-sm text-[#555861]">
            En solo 3 pasos pasas de explorar el catálogo a obtener tu diploma acreditado.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {HOW_IT_WORKS_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="bg-white border border-[#D1D5DB] rounded-3xl p-6 sm:p-7 shadow-xs space-y-4 relative overflow-hidden hover:border-[#F2412C]/50 transition"
              >
                <div className="flex items-center justify-between">
                  <div className="w-12 h-12 rounded-2xl bg-[#F2412C]/10 border border-[#F2412C]/20 text-[#F2412C] flex items-center justify-center">
                    <Icon className="w-6 h-6" />
                  </div>
                  <span className="text-3xl font-black text-[#E4E6EA] select-none">{item.step}</span>
                </div>

                <div className="space-y-1.5">
                  <h3 className="text-base font-black text-[#2B2D33]">{item.title}</h3>
                  <p className="text-xs text-[#555861] leading-relaxed">{item.description}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* =================================================================== */}
      {/* 4. CERTIFICADOS VERIFICABLES                                        */}
      {/* =================================================================== */}
      <section id="certificados" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 scroll-mt-24">
        <div className="bg-white border border-[#D1D5DB] rounded-[2rem] p-6 sm:p-10 shadow-sm grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-black uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Acreditación Digital Auténtica</span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-black text-[#2B2D33] tracking-tight">
              Certificados verificables con código único y QR
            </h2>

            <p className="text-xs sm:text-sm text-[#555861] leading-relaxed">
              Cada estudiante que aprueba un programa recibe un certificado oficial en formato A4 horizontal listo para imprimir en PDF y compartir. Cualquier institución o reclutador puede validar su autenticidad al instante.
            </p>

            {/* Buscador rápido de código */}
            <form onSubmit={handleQuickVerify} className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#555861] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={verifyInput}
                  onChange={(e) => setVerifyInput(e.target.value.toUpperCase())}
                  placeholder="Ingresa un código (ej. EDU-STRAT-2026-001)"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#F8F9FA] border border-[#D1D5DB] text-xs font-mono uppercase text-[#2B2D33] focus:bg-white focus:outline-none focus:border-[#F2412C]"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#2B2D33] hover:bg-black text-white text-xs font-black transition cursor-pointer shrink-0"
              >
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>Verificar Certificado</span>
              </button>
            </form>
          </div>

          <div className="lg:col-span-5">
            <div className="bg-[#2B2D33] text-white rounded-3xl p-6 space-y-4 border-2 border-[#F2412C]/40 shadow-lg">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-[#F2412C]">
                    EducaSuite 360
                  </span>
                  <h3 className="text-sm font-black text-white">Registro de Validez Pública</h3>
                </div>
                <div className="w-11 h-11 rounded-xl bg-white text-[#2B2D33] flex items-center justify-center shrink-0">
                  <QrCode className="w-7 h-7" />
                </div>
              </div>

              <ul className="space-y-2.5 text-xs text-[#E4E6EA]">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>Consulta pública sin necesidad de iniciar sesión.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>Muestra nombre completo, curso, carga horaria y fecha de emisión.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <span>Descarga directa en PDF limpio y enlace compartible.</span>
                </li>
              </ul>

              <button
                type="button"
                onClick={() => onOpenVerify('EDU-STRAT-2026-001')}
                className="w-full py-2.5 rounded-xl bg-[#F2412C] hover:bg-[#D93522] text-white text-xs font-black transition cursor-pointer"
              >
                Probar verificación con código demo
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* =================================================================== */}
      {/* 5. PREGUNTAS FRECUENTES (FAQ)                                       */}
      {/* =================================================================== */}
      <section id="faq" className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 scroll-mt-24">
        <div className="text-center space-y-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#F2412C] bg-[#F2412C]/10 px-3 py-1 rounded-full border border-[#F2412C]/20">
            <HelpCircle className="w-3.5 h-3.5" /> Dudas Comunes
          </span>
          <h2 className="text-2xl sm:text-3xl font-black text-[#2B2D33] tracking-tight">
            Preguntas Frecuentes
          </h2>
          <p className="text-xs sm:text-sm text-[#555861]">
            Todo lo que necesitas saber antes de comenzar tu primer curso.
          </p>
        </div>

        <div className="space-y-3">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openFaqIndex === idx;
            return (
              <div
                key={item.question}
                className={`bg-white border rounded-2xl overflow-hidden transition shadow-xs ${
                  isOpen ? 'border-[#F2412C]/50' : 'border-[#D1D5DB]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 cursor-pointer hover:bg-[#F8F9FA] transition"
                >
                  <span className="text-xs sm:text-sm font-black text-[#2B2D33]">
                    {item.question}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#F2412C] shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 pt-1 text-xs text-[#555861] leading-relaxed border-t border-[#E4E6EA] bg-[#F8F9FA]/50 animate-fade-in">
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
