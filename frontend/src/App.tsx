import React, { useState, useEffect } from 'react';
import { 
  BookOpen, 
  CheckCircle2, 
  Lock, 
  Play, 
  FileText, 
  ChevronDown, 
  LogIn, 
  LogOut, 
  Award, 
  Clock, 
  Layers, 
  GraduationCap, 
  ShieldCheck, 
  Sparkles,
  ShoppingBag,
  UserCheck,
  AlertCircle,
  Menu,
  Search,
  X,
  User as UserIcon,
  PlayCircle,
  SearchX,
  RotateCcw,
  CreditCard,
  ExternalLink,
  FileDown
} from 'lucide-react';

import Sidebar, { type AppTab, type AdminSubTab } from './Sidebar';
import AdminPanel from './AdminPanel';
import YouTubeTracker from './YouTubeTracker';
import TeacherCoursesView from './TeacherCoursesView';
import CertificateModal from './CertificateModal';
import VerifyCertificateModal from './VerifyCertificateModal';
import UnitClassroomView from './UnitClassroomView';
import StudentGradesView from './StudentGradesView';
import StudentCertificatesView from './StudentCertificatesView';
import UserProfileView from './UserProfileView';
import DashboardHomeView from './DashboardHomeView';
import CourseCatalogView from './CourseCatalogView';
import PublicLandingView, { PublicHeader, PublicFooter } from './PublicLandingView';
import GoogleAuthButton from './GoogleAuthButton';
import GuidedTour, { hasSeenTour, markTourSeen } from './GuidedTour';
import NotificationBell, { type NotificationItem } from './NotificationBell';
import CheckoutView, { type CheckoutCourse, type CheckoutExistingOrder } from './CheckoutView';
import SaleReceiptModal from './SaleReceiptModal';
import LegalPageView, { type LegalDocKey, LEGAL_VERSION } from './LegalPageView';
import AuthRecoveryView, { type AuthRecoveryRoute } from './AuthRecoveryView';
import ConfettiCelebration from './ConfettiCelebration';
import LoadingSkeleton from './LoadingSkeleton';
import EmptyState from './EmptyState';
import ErrorState from './ErrorState';
import { api, setCsrfToken as setGlobalCsrfToken, setOnUnauthorized } from './api';

interface User {
  id: number;
  email: string;
  fullName: string;
  role: string;
}

interface CourseSummary {
  id: number;
  title: string;
  slug: string;
  description: string;
  thumbnailUrl: string | null;
  price: string;
  currency: string;
  status: string;
  minWatchPercentage: number;
  teacherName?: string;
  lessonsCount?: number;
}

interface EnrolledCourse {
  enrollmentId: number;
  status: 'active' | 'completed' | 'cancelled';
  createdAt: string;
  completedAt: string | null;
  courseId: number;
  title: string;
  slug: string;
  thumbnailUrl: string | null;
  description: string;
  price: string;
  currency: string;
  totalLessons: number;
  completedLessons: number;
  progressPercentage: number;
  resumeLessonId?: number | null;
  resumeLessonTitle?: string | null;
}

interface ClassroomLesson {
  id: number;
  title: string;
  description?: string | null;
  orderIndex: number;
  isLocked: boolean;
  isCompleted: boolean;
  progressId: number | null;
  currentWatchPercentage: number;
  lastPositionSeconds: number;
  studyMaterialUrl?: string | null;
  studyMaterialContent?: string | null;
  video: {
    id: number;
    providerRef: string;
    durationSeconds: number;
  } | null;
}

interface ClassroomModule {
  id: number;
  title: string;
  description: string | null;
  orderIndex: number;
  isLocked: boolean;
  lessons: ClassroomLesson[];
}

interface ClassroomData {
  course: {
    id: number;
    title: string;
    slug: string;
    description: string;
    minWatchPercentage: number;
  };
  enrollment: {
    id: number;
    status: 'active' | 'completed';
    completedAt: string | null;
  };
  overallProgress: {
    totalLessons: number;
    completedLessons: number;
    percentage: number;
  };
  modules: ClassroomModule[];
}

interface CourseDetail {
  id: number;
  title: string;
  slug: string;
  description: string;
  thumbnailUrl: string | null;
  price: string;
  currency: string;
  status: string;
  minWatchPercentage: number;
  modules: {
    id: number;
    title: string;
    description: string | null;
    orderIndex: number;
    lessons: {
      id: number;
      title: string;
      orderIndex: number;
      status: string;
      isFreePreview?: boolean;
      previewAvailable?: boolean;
      videoDurationSeconds: number | null;
    }[];
  }[];
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>('landing');
  const [adminSubTab, setAdminSubTab] = useState<AdminSubTab>('summary');
  
  // Catálogo y cursos
  const [catalog, setCatalog] = useState<CourseSummary[]>([]);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogPriceFilter, setCatalogPriceFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [isCatalogLoading, setIsCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [myCourses, setMyCourses] = useState<EnrolledCourse[]>([]);
  const [isMyCoursesLoading, setIsMyCoursesLoading] = useState(false);
  const [myCoursesError, setMyCoursesError] = useState<string | null>(null);
  const [myOrders, setMyOrders] = useState<any[]>([]);
  const [isMyOrdersLoading, setIsMyOrdersLoading] = useState(false);
  const [myOrdersError, setMyOrdersError] = useState<string | null>(null);
  const [selectedReceiptUrl, setSelectedReceiptUrl] = useState<string | null>(null);
  const [selectedSaleReceiptOrderId, setSelectedSaleReceiptOrderId] = useState<number | null>(null);
  const [previewModal, setPreviewModal] = useState<{
    loading: boolean;
    error: string | null;
    courseTitle: string;
    lessonTitle: string;
    description: string | null;
    providerRef: string | null;
    durationSeconds: number | null;
  } | null>(null);
  const [courseDetail, setCourseDetail] = useState<CourseDetail | null>(null);
  const [classroomData, setClassroomData] = useState<ClassroomData | null>(null);
  const [selectedLesson, setSelectedLesson] = useState<ClassroomLesson | null>(null);
  const [expandedModules, setExpandedModules] = useState<number[]>([]);
  const [classroomViewMode, setClassroomViewMode] = useState<'content' | 'grades'>('content');
  const [pendingOrders, setPendingOrders] = useState<any[]>([]);
  const [teacherSubTab, setTeacherSubTab] = useState<'teaching' | 'enrolled'>('teaching');
  const [checkoutContext, setCheckoutContext] = useState<{
    course: CheckoutCourse;
    existingOrder?: CheckoutExistingOrder | null;
    returnTab: AppTab;
  } | null>(null);

  // Auth modal y formulario
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [acceptedLegal, setAcceptedLegal] = useState(false);
  const [pendingGoogleToken, setPendingGoogleToken] = useState<string | null>(null);
  const [pendingGoogleLegalChecked, setPendingGoogleLegalChecked] = useState(false);
  const [legalRoute, setLegalRoute] = useState<LegalDocKey | null>(() => {
    const path = window.location.pathname.replace(/\/+$/, '');
    if (path === '/terminos') return 'terminos';
    if (path === '/privacidad') return 'privacidad';
    if (path === '/reembolsos') return 'reembolsos';
    return null;
  });
  const [authRecoveryRoute, setAuthRecoveryRoute] = useState<AuthRecoveryRoute | null>(() => {
    const path = window.location.pathname.replace(/\/+$/, '');
    if (path === '/recuperar-clave') return 'forgot';
    if (path === '/restablecer-clave') return 'reset';
    if (path === '/verificar-correo') return 'verify';
    return null;
  });
  const [recoveryToken, setRecoveryToken] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('token');
  });
  const [authMsg, setAuthMsg] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  // Estado para Login a Pantalla Completa (Tarea A: cerrar sesión real)
  const [isFullScreenLogin, setIsFullScreenLogin] = useState(false);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  // Recorrido guiado por rol (Tarea 4)
  const [isTourOpen, setIsTourOpen] = useState(false);

  // Certificados oficiales y validación pública
  const [selectedCertificateEnrollmentId, setSelectedCertificateEnrollmentId] = useState<number | null>(null);
  const [selectedInitialCertificate, setSelectedInitialCertificate] = useState<import('./CertificateModal').CertificateData | null>(null);
  const [isCertificateModalOpen, setIsCertificateModalOpen] = useState(false);
  const [verifyCertificateCode, setVerifyCertificateCode] = useState<string | null>(null);
  const [isVerifyModalOpen, setIsVerifyModalOpen] = useState(false);

  // Capturar parámetro ?verify=CODE en la URL al cargar y sincronizar historial en rutas legales
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const verify = params.get('verify');
    if (verify) {
      setVerifyCertificateCode(verify);
      setIsVerifyModalOpen(true);
    }

    const handlePopState = () => {
      const path = window.location.pathname.replace(/\/+$/, '');
      const urlParams = new URLSearchParams(window.location.search);
      if (path === '/terminos') {
        setLegalRoute('terminos');
        setAuthRecoveryRoute(null);
      } else if (path === '/privacidad') {
        setLegalRoute('privacidad');
        setAuthRecoveryRoute(null);
      } else if (path === '/reembolsos') {
        setLegalRoute('reembolsos');
        setAuthRecoveryRoute(null);
      } else if (path === '/recuperar-clave') {
        setAuthRecoveryRoute('forgot');
        setLegalRoute(null);
      } else if (path === '/restablecer-clave') {
        setAuthRecoveryRoute('reset');
        setRecoveryToken(urlParams.get('token'));
        setLegalRoute(null);
      } else if (path === '/verificar-correo') {
        setAuthRecoveryRoute('verify');
        setRecoveryToken(urlParams.get('token'));
        setLegalRoute(null);
      } else {
        setLegalRoute(null);
        setAuthRecoveryRoute(null);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateToAuthRecovery = (route: AuthRecoveryRoute) => {
    const pathMap: Record<AuthRecoveryRoute, string> = {
      forgot: '/recuperar-clave',
      reset: '/restablecer-clave',
      verify: '/verificar-correo',
    };
    const targetPath = pathMap[route];
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setLegalRoute(null);
    setAuthRecoveryRoute(route);
    setRecoveryToken(null);
    setAuthModalOpen(false);
    setIsFullScreenLogin(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const exitAuthRecovery = (openLoginAfter = false) => {
    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
    setAuthRecoveryRoute(null);
    setRecoveryToken(null);
    if (openLoginAfter) {
      setAuthMode('login');
      setAuthMsg(null);
      setAuthModalOpen(true);
    }
  };

  const navigateToLegalPage = (doc: LegalDocKey) => {
    const targetPath = `/${doc}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setLegalRoute(doc);
    setAuthModalOpen(false);
    setIsFullScreenLogin(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const exitLegalPage = () => {
    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }
    setLegalRoute(null);
  };

  // Limpiar completamente todo el estado de la sesión anterior
  const purgeAllSessionState = () => {
    setCurrentUser(null);
    setClassroomData(null);
    setSelectedLesson(null);
    setExpandedModules([]);
    setMyCourses([]);
    setMyOrders([]);
    setSelectedReceiptUrl(null);
    setSelectedSaleReceiptOrderId(null);
    setCourseDetail(null);
    setPendingOrders([]);
    setCheckoutContext(null);
    setTeacherSubTab('teaching');
    setAdminSubTab('summary');
    setIsWizardOpenInTeacherView(false);
    setIsMobileMenuOpen(false);
    setEmail('');
    setPassword('');
    setFullName('');
    setAcceptedLegal(false);
    setPendingGoogleToken(null);
    setPendingGoogleLegalChecked(false);
    setAuthMsg(null);
    setAuthModalOpen(false);
    setGlobalCsrfToken('');
    sessionStorage.clear();
  };

  useEffect(() => {
    // Interceptor reactivo global para 401 y expiración de sesión
    setOnUnauthorized((notice) => {
      purgeAllSessionState();
      setIsFullScreenLogin(true);
      setSessionNotice(notice || 'Sesión cerrada');
      setActiveTab('landing');
    });

    return () => setOnUnauthorized(null);
  }, []);

  // Navegación según el rol al iniciar sesión o cargar página
  const navigateToRoleHome = (user: User | null) => {
    if (!user) {
      setActiveTab('landing');
      return;
    }
    setActiveTab('home');
    if (user.role === 'estudiante' || user.role === 'student') {
      loadMyCourses();
      loadMyOrders();
    }
  };

  // Redirección estricta si un rol abre una vista que no le corresponde (Tarea B)
  useEffect(() => {
    if (!currentUser) {
      if (activeTab !== 'landing' && activeTab !== 'catalog' && activeTab !== 'course-detail') {
        setActiveTab('landing');
      }
      return;
    }

    const role = currentUser.role;
    if (role === 'admin' || role === 'superadmin') {
      if (activeTab !== 'admin' && activeTab !== 'profile' && activeTab !== 'home') {
        setActiveTab('home');
      }
    } else if (role === 'docente' || role === 'teacher') {
      if (activeTab !== 'teacher-courses' && activeTab !== 'create-course' && activeTab !== 'profile' && activeTab !== 'home') {
        setActiveTab('home');
      }
    } else {
      // Estudiante
      const allowedStudentTabs: AppTab[] = [
        'home',
        'my-courses',
        'my-certificates',
        'my-orders',
        'catalog',
        'course-detail',
        'classroom',
        'profile',
      ];
      if (!allowedStudentTabs.includes(activeTab)) {
        setActiveTab('home');
      }
    }
  }, [currentUser, activeTab]);

  // Navegación Sidebar y Control Responsive
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [createCourseTrigger, setCreateCourseTrigger] = useState(0);
  const [isWizardOpenInTeacherView, setIsWizardOpenInTeacherView] = useState(false);

  const handleCreateCourseFromSidebar = () => {
    setActiveTab('create-course');
    setCreateCourseTrigger((prev) => prev + 1);
    setIsMobileMenuOpen(false);
  };

  const handleNavigateNotification = (item: NotificationItem) => {
    if (!currentUser) return;
    const isStudent = currentUser.role === 'estudiante' || currentUser.role === 'student';
    const courseSlug = item.metadata?.courseSlug as string | undefined;

    if (item.link === 'my-courses') {
      loadMyCourses();
      setActiveTab('my-courses');
    } else if (item.link === 'my-orders') {
      loadMyOrders();
      setActiveTab('my-orders');
    } else if (item.link === 'my-certificates') {
      setActiveTab('my-certificates');
    } else if (item.link === 'teacher-courses') {
      setActiveTab(isStudent ? 'home' : 'teacher-courses');
    } else if (item.link === 'grades') {
      if (isStudent && courseSlug) {
        enterClassroom(courseSlug);
      } else if (isStudent) {
        loadMyCourses();
        setActiveTab('my-courses');
      } else {
        setActiveTab('teacher-courses');
      }
    } else if (item.link === 'classroom') {
      if (isStudent && courseSlug) {
        enterClassroom(courseSlug);
      } else if (!isStudent) {
        setActiveTab('teacher-courses');
      }
    } else if (item.link === 'admin') {
      if (!isStudent) {
        const targetSubTab = (item.metadata?.adminTab as AdminSubTab) || 'orders';
        setAdminSubTab(targetSubTab);
        setActiveTab('admin');
      }
    }
  };

  const getHeaderSectionTitle = (): string => {
    switch (activeTab) {
      case 'home':
        return 'Panel Principal';
      case 'catalog':
        return 'Catálogo de Cursos';
      case 'course-detail':
        return courseDetail?.title || 'Detalle del Curso';
      case 'checkout':
        return 'Checkout y Facturación';
      case 'my-courses':
        return 'Mis Cursos';
      case 'my-certificates':
        return 'Mis Certificados';
      case 'my-orders':
        return 'Mis Pagos y Órdenes';
      case 'teacher-courses':
        return 'Gestión Docente';
      case 'create-course':
        return 'Crear Nuevo Curso';
      case 'classroom':
        return classroomData?.course?.title || 'Aula Virtual';
      case 'admin':
        return 'Administración';
      case 'profile':
        return 'Mi Perfil';
      default:
        return 'EducaSuite 360';
    }
  };

  useEffect(() => {
    checkAuth();
    loadCatalog();
  }, []);

  useEffect(() => {
    if (currentUser) {
      loadMyCourses();
      loadMyOrders();
    } else {
      setIsTourOpen(false);
    }
  }, [currentUser]);

  // Mostrar el recorrido guiado la primera vez que entra cada usuario/rol a su pantalla de inicio
  useEffect(() => {
    if (currentUser && activeTab === 'home' && !isFullScreenLogin) {
      if (!hasSeenTour(currentUser.id, currentUser.role)) {
        const timer = window.setTimeout(() => {
          setIsTourOpen(true);
        }, 450);
        return () => window.clearTimeout(timer);
      }
    }
  }, [currentUser, activeTab, isFullScreenLogin]);

  // Mensaje flotante automático
  const showToast = (type: 'success' | 'error' | 'info', text: string) => {
    setToast({ type, text });
    setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const checkAuth = async () => {
    try {
      const res = await api('/api/auth/me', { skipAuthRedirect: true });
      if (res.ok) {
        const data = await res.json();
        setCurrentUser(data.user);
        if (data.csrfToken) {
          setGlobalCsrfToken(data.csrfToken);
        }
        navigateToRoleHome(data.user);
      } else {
        setCurrentUser(null);
      }
    } catch {
      setCurrentUser(null);
    }
  };

  const loadCatalog = async (searchParam?: string, filterParam?: 'all' | 'free' | 'paid') => {
    setIsCatalogLoading(true);
    setCatalogError(null);
    try {
      const s = searchParam !== undefined ? searchParam : catalogSearch;
      const f = filterParam !== undefined ? filterParam : catalogPriceFilter;
      const params = new URLSearchParams();
      if (s.trim()) params.append('search', s.trim());
      if (f && f !== 'all') params.append('priceType', f);

      const res = await api(`/api/courses?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setCatalog(data);
      } else {
        setCatalogError('No pudimos cargar el catálogo de cursos en este momento.');
      }
    } catch (err) {
      console.error('Error cargando catálogo:', err);
      setCatalogError('Error de conexión con el servidor al cargar el catálogo.');
    } finally {
      setIsCatalogLoading(false);
    }
  };

  // Debounce para búsqueda en catálogo (V2.1)
  useEffect(() => {
    const timer = setTimeout(() => {
      loadCatalog(catalogSearch, catalogPriceFilter);
    }, 280);
    return () => clearTimeout(timer);
  }, [catalogSearch]);

  const loadMyCourses = async () => {
    setIsMyCoursesLoading(true);
    setMyCoursesError(null);
    try {
      const res = await api('/api/courses/my/enrolled');
      if (res.ok) {
        const data = await res.json();
        setMyCourses(data);
      } else {
        setMyCoursesError('No se pudieron cargar tus cursos inscritos.');
      }
    } catch (err) {
      console.error('Error cargando cursos inscritos:', err);
      setMyCoursesError('Error de conexión con el servidor al cargar tus cursos.');
    } finally {
      setIsMyCoursesLoading(false);
    }
  };

  const loadMyOrders = async () => {
    setIsMyOrdersLoading(true);
    setMyOrdersError(null);
    try {
      const res = await api('/api/orders/my');
      if (res.ok) {
        const data = await res.json();
        setMyOrders(data);
        setPendingOrders(data.filter((o: any) => o.status === 'pending'));
      } else {
        setMyOrdersError('No se pudo cargar tu historial de pagos.');
      }
    } catch (err) {
      console.error('Error cargando órdenes:', err);
      setMyOrdersError('Error de conexión con el servidor al consultar tus pagos.');
    } finally {
      setIsMyOrdersLoading(false);
    }
  };

  const loadCourseDetail = async (slug: string) => {
    try {
      let res = await api(`/api/courses/${slug}`);
      if (!res.ok && currentUser && ['admin', 'superadmin', 'docente'].includes(currentUser.role)) {
        res = await api(`/api/courses/preview/${slug}`);
      }
      if (res.ok) {
        const data = await res.json();
        setCourseDetail(data);
        setActiveTab('course-detail');
      } else {
        showToast('error', 'No se pudo cargar el detalle del curso');
      }
    } catch (err) {
      showToast('error', 'Error de conexión');
    }
  };

  const enterClassroom = async (slug: string, resumeLessonId?: number | null) => {
    try {
      const res = await api(`/api/courses/${slug}/classroom`);
      if (res.ok) {
        const data: ClassroomData = await res.json();
        setClassroomData(data);
        setActiveTab('classroom');
        setClassroomViewMode('content');

        // Expandir todos los módulos desbloqueados por defecto
        const unlockedModuleIds = data.modules.filter((m) => !m.isLocked).map((m) => m.id);
        setExpandedModules(unlockedModuleIds);

        let foundLesson: ClassroomLesson | null = null;

        // 1. Si viene resumeLessonId del backend, intentar seleccionarla si no está bloqueada
        if (resumeLessonId) {
          for (const mod of data.modules) {
            const candidate = mod.lessons.find((les) => les.id === resumeLessonId);
            if (candidate && !candidate.isLocked) {
              foundLesson = candidate;
              break;
            }
          }
        }

        // 2. Si no, buscar la última lección vista con progreso en curso (incompleta pero con avance)
        if (!foundLesson) {
          for (const mod of data.modules) {
            if (!mod.isLocked) {
              for (const les of mod.lessons) {
                if (!les.isCompleted && (les.currentWatchPercentage > 0 || les.lastPositionSeconds > 0)) {
                  foundLesson = les;
                  break;
                }
              }
              if (foundLesson) break;
            }
          }
        }

        // 3. Si no, seleccionar la primera lección pendiente (desbloqueada e incompleta)
        if (!foundLesson) {
          for (const mod of data.modules) {
            if (!mod.isLocked) {
              for (const les of mod.lessons) {
                if (!les.isCompleted) {
                  foundLesson = les;
                  break;
                }
              }
              if (foundLesson) break;
            }
          }
        }

        // 4. Fallback si todas están completas o ninguna coincide: primera lección del curso
        if (!foundLesson && data.modules[0]?.lessons[0]) {
          foundLesson = data.modules[0].lessons[0];
        }

        setSelectedLesson(foundLesson);
      } else if (res.status === 403) {
        showToast('error', 'No tienes una inscripción activa a este curso');
      } else {
        showToast('error', 'No se pudo cargar el aula virtual');
      }
    } catch (err) {
      showToast('error', 'Error al acceder al aula');
    }
  };

  const openCheckoutForCourse = (
    courseObj: CheckoutCourse,
    existingOrder?: CheckoutExistingOrder | null,
    returnTab: AppTab = 'catalog',
  ) => {
    setCheckoutContext({ course: courseObj, existingOrder: existingOrder || null, returnTab });
    setActiveTab('checkout');
  };

  const handleEnrollOrBuy = async (courseId: number, price: string) => {
    if (!currentUser) {
      setAuthModalOpen(true);
      return;
    }

    if (Number(price) > 0) {
      const targetFromDetail = courseDetail && courseDetail.id === courseId ? courseDetail : null;
      const targetFromCatalog = catalog.find((c) => c.id === courseId) || null;
      const resolvedCourse = targetFromDetail || targetFromCatalog;

      if (resolvedCourse) {
        const existingPending = pendingOrders.find((o) => Number(o.courseId) === Number(courseId));
        openCheckoutForCourse(
          {
            id: resolvedCourse.id,
            title: resolvedCourse.title,
            slug: resolvedCourse.slug,
            description: resolvedCourse.description,
            thumbnailUrl: resolvedCourse.thumbnailUrl,
            price: String(resolvedCourse.price),
            currency: resolvedCourse.currency || 'BOB',
            instructorName: (resolvedCourse as any).instructorName || null,
          },
          existingPending
            ? {
                id: existingPending.id,
                courseId: existingPending.courseId,
                amount: existingPending.amount,
                currency: existingPending.currency,
                status: existingPending.status,
                receiptUrl: existingPending.receiptUrl,
                billingNit: existingPending.billingNit,
                billingName: existingPending.billingName,
              }
            : null,
          activeTab === 'course-detail' ? 'course-detail' : 'catalog',
        );
        return;
      }
    }

    try {
      const res = await api('/api/orders', {
        method: 'POST',
        body: JSON.stringify({ courseId }),
      });

      const data = await res.json();

      if (res.ok) {
        if (Number(price) === 0) {
          showToast('success', '¡Inscripción exitosa! Bienvenido al curso.');
          await loadMyCourses();
          if (courseDetail) {
            await enterClassroom(courseDetail.slug);
          }
        } else {
          const order = data.order || data;
          showToast(
            'success',
            `Orden #${order.id} creada por ${order.amount} ${order.currency}. Sube tu comprobante en Mis Pagos.`
          );
          await loadMyOrders();
          if (courseDetail) {
            await loadCourseDetail(courseDetail.slug);
          }
        }
      } else {
        showToast('error', data.message || 'Error al procesar inscripción');
      }
    } catch (err: any) {
      showToast('error', err.message || 'Error de comunicación');
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthMsg(null);
    try {
      const res = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Credenciales inválidas');

      setCurrentUser(data.user);
      if (data.csrfToken) {
        setGlobalCsrfToken(data.csrfToken);
      }
      setIsFullScreenLogin(false);
      setSessionNotice(null);
      setAuthModalOpen(false);
      setEmail('');
      setPassword('');
      showToast('success', `¡Bienvenido, ${data.user.fullName}!`);
      navigateToRoleHome(data.user);
    } catch (err: any) {
      setAuthMsg({ type: 'error', text: err.message });
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthMsg(null);
    if (!acceptedLegal) {
      setAuthMsg({
        type: 'error',
        text: 'Debes aceptar los términos y la política de privacidad para crear tu cuenta.',
      });
      return;
    }
    try {
      const res = await api('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          email,
          password,
          fullName,
          acceptedLegal: true,
          legalVersion: LEGAL_VERSION,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Error en el registro');

      setAuthMsg({ type: 'success', text: '¡Cuenta creada! Ya puedes iniciar sesión.' });
      setAuthMode('login');
      setPassword('');
      setAcceptedLegal(false);
    } catch (err: any) {
      setAuthMsg({ type: 'error', text: err.message });
    }
  };

  const handleQuickLogin = (demoEmail: string, demoPass: string) => {
    setEmail(demoEmail);
    setPassword(demoPass);
    setAuthMode('login');
  };

  const handleGoogleLogin = async (idToken: string, explicitLegalAccepted?: boolean) => {
    setAuthMsg(null);
    const acceptFlag = explicitLegalAccepted ?? (authMode === 'register' ? acceptedLegal : false);
    try {
      const res = await api('/api/auth/google', {
        method: 'POST',
        body: JSON.stringify({
          idToken,
          acceptedLegal: acceptFlag,
          legalVersion: LEGAL_VERSION,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data?.code === 'LEGAL_ACCEPTANCE_REQUIRED') {
          setPendingGoogleToken(idToken);
          setPendingGoogleLegalChecked(false);
          setAuthMsg({
            type: 'error',
            text: data.message || 'Debes aceptar los términos y la política de privacidad para continuar con Google.',
          });
          return;
        }
        throw new Error(data.message || 'Error al iniciar sesión con Google');
      }

      setCurrentUser(data.user);
      if (data.csrfToken) {
        setGlobalCsrfToken(data.csrfToken);
      }
      setAuthModalOpen(false);
      setIsFullScreenLogin(false);
      setSessionNotice(null);
      setEmail('');
      setPassword('');
      setFullName('');
      setAcceptedLegal(false);
      setPendingGoogleToken(null);
      setPendingGoogleLegalChecked(false);
      showToast('success', `¡Bienvenido, ${data.user.fullName}!`);
      navigateToRoleHome(data.user);
    } catch (err: any) {
      setAuthMsg({ type: 'error', text: err.message || 'Error al autenticar con Google' });
    }
  };

  const handleLogout = async () => {
    try {
      await api('/api/auth/logout', { method: 'POST', skipAuthRedirect: true });
    } catch (err) {
      console.error('Error al cerrar sesión:', err);
    } finally {
      purgeAllSessionState();
      setIsFullScreenLogin(true);
      setSessionNotice('Sesión cerrada');
      setActiveTab('landing');
    }
  };

  const toggleModule = (modId: number) => {
    setExpandedModules((prev) =>
      prev.includes(modId) ? prev.filter((id) => id !== modId) : [...prev, modId]
    );
  };

  // Renderizador de tarjetas de cursos inscritos para estudiante (V2.2)
  const renderEnrolledCourseCards = (coursesList: EnrolledCourse[]) => {
    if (isMyCoursesLoading) {
      return <LoadingSkeleton variant="cards" count={3} />;
    }

    if (myCoursesError) {
      return (
        <ErrorState
          title="No pudimos cargar tus cursos"
          message={myCoursesError}
          onRetry={loadMyCourses}
        />
      );
    }

    if (coursesList.length === 0) {
      return (
        <EmptyState
          icon={<BookOpen className="w-8 h-8" />}
          title="Aún no tienes cursos inscritos"
          description="Inscríbete a un curso del catálogo para comenzar a aprender con certificación en tiempo real."
          action={{
            label: 'Explorar Catálogo de Cursos',
            icon: <BookOpen className="w-4 h-4" />,
            onClick: () => setActiveTab('catalog'),
          }}
        />
      );
    }

    return (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {coursesList.map((c) => {
          const isCompleted =
            c.status === 'completed' || (c.totalLessons > 0 && c.completedLessons >= c.totalLessons);

          return (
            <div
              key={c.enrollmentId}
              className="group bg-white border border-[#D1D5DB] hover:border-[#2B2D33]/40 rounded-3xl overflow-hidden shadow-xs hover:shadow-md transition flex flex-col justify-between"
            >
              <div>
                {/* Portada / Thumbnail */}
                <div className="relative h-44 w-full bg-[#2B2D33] overflow-hidden">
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
                      <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center text-white mb-2">
                        <BookOpen className="w-6 h-6" />
                      </div>
                      <span className="text-xs font-bold text-[#E4E6EA] line-clamp-1 max-w-[200px]">
                        {c.slug}
                      </span>
                    </div>
                  )}

                  {/* Etiqueta Completado / En Curso */}
                  <div className="absolute top-3 left-3">
                    {isCompleted ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-emerald-600 text-white shadow-md">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Completado
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider bg-[#2B2D33]/90 text-white border border-white/20 shadow-md">
                        <Clock className="w-3 h-3 text-[#F2412C]" />
                        En Curso
                      </span>
                    )}
                  </div>

                  {/* Porcentaje en esquina superior derecha */}
                  <div className="absolute top-3 right-3">
                    <span className="px-2.5 py-1 rounded-xl text-[11px] font-black bg-white/95 text-[#2B2D33] shadow-md border border-white/40">
                      {c.progressPercentage}%
                    </span>
                  </div>
                </div>

                {/* Información del Curso */}
                <div className="p-6 space-y-2">
                  <h3 className="text-base font-bold text-[#2B2D33] group-hover:text-[#F2412C] transition line-clamp-2">
                    {c.title}
                  </h3>
                  {c.description && (
                    <p className="text-xs text-[#555861] line-clamp-2 leading-relaxed">
                      {c.description}
                    </p>
                  )}
                </div>
              </div>

              {/* Barra de progreso y Botón Continuar donde lo dejé */}
              <div className="p-6 pt-0 space-y-4">
                <div className="space-y-1.5 pt-3 border-t border-[#E4E6EA]">
                  <div className="flex justify-between items-center text-[11px]">
                    <span className="font-bold text-[#555861]">Progreso del curso</span>
                    <span className="font-extrabold text-[#2B2D33]">{c.progressPercentage}%</span>
                  </div>
                  <div className="w-full bg-[#E4E6EA] h-2.5 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isCompleted ? 'bg-emerald-500' : 'bg-[#F2412C]'
                      }`}
                      style={{ width: `${Math.max(c.progressPercentage, 4)}%` }}
                    />
                  </div>
                  <div className="flex justify-between items-center text-[11px] text-[#555861]">
                    <span>{c.completedLessons} de {c.totalLessons} lecciones aprobadas</span>
                    {c.resumeLessonTitle && (
                      <span
                        className="text-[#F2412C] font-semibold truncate max-w-[130px]"
                        title={c.resumeLessonTitle}
                      >
                        {isCompleted ? 'Finalizado' : `Sig: ${c.resumeLessonTitle}`}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => enterClassroom(c.slug, c.resumeLessonId)}
                    className="flex-1 bg-[#F2412C] hover:bg-[#D93522] text-white text-xs font-bold py-3 px-4 rounded-xl transition flex items-center justify-center gap-2 shadow-md shadow-[#F2412C]/20 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{isCompleted ? 'Repasar Curso' : 'Continuar donde lo dejé'}</span>
                  </button>
                  {isCompleted && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedCertificateEnrollmentId(c.enrollmentId);
                        setIsCertificateModalOpen(true);
                      }}
                      className="px-3.5 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black transition flex items-center justify-center gap-1.5 shadow-md shadow-amber-500/20 cursor-pointer shrink-0"
                      title="Ver Certificado Oficial"
                    >
                      <Award className="w-4 h-4" />
                      <span className="hidden sm:inline">Certificado</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  // Vistas reutilizables de Catálogo y Detalle (compartidas entre visitante público y estudiante)
  const catalogViewContent = (
    <CourseCatalogView
      courses={catalog}
      myCourses={myCourses}
      isLoading={isCatalogLoading}
      error={catalogError}
      onRetry={() => loadCatalog(catalogSearch, catalogPriceFilter)}
      searchTerm={catalogSearch}
      priceFilter={catalogPriceFilter}
      onSearchChange={(term) => {
        setCatalogSearch(term);
        loadCatalog(term, catalogPriceFilter);
      }}
      onPriceFilterChange={(flt) => {
        setCatalogPriceFilter(flt);
        loadCatalog(catalogSearch, flt);
      }}
      onViewDetails={(slug) => loadCourseDetail(slug)}
      onEnterClassroom={(slug) => enterClassroom(slug)}
      onEnrollOrBuy={(courseId, price) => handleEnrollOrBuy(courseId, price)}
    />
  );

  const courseDetailViewContent = courseDetail ? (
    <div className="space-y-8 animate-fade-in max-w-5xl mx-auto">
      <button
        onClick={() => setActiveTab('catalog')}
        className="text-xs font-bold text-[#555861] hover:text-[#F2412C] flex items-center gap-2 transition cursor-pointer"
      >
        ← Volver al Catálogo
      </button>

      {/* Cabecera del Curso */}
      <div className="bg-white border border-[#D1D5DB] rounded-3xl p-8 shadow-xs flex flex-col md:flex-row gap-8 items-start justify-between">
        <div className="space-y-4 max-w-2xl">
          <div className="flex items-center gap-3">
            <span className="text-xs font-black uppercase px-3 py-1 rounded-xl bg-[#F2412C]/20 text-[#F2412C] border border-[#F2412C]/30">
              {Number(courseDetail.price) === 0 ? 'Curso Gratuito' : `${courseDetail.price} ${courseDetail.currency}`}
            </span>
            <span className="text-xs text-[#555861] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" /> Requisito de aprobación: {courseDetail.minWatchPercentage}%
            </span>
          </div>
          <h1 className="text-3xl font-black text-[#2B2D33]">{courseDetail.title}</h1>
          <p className="text-sm text-[#555861] leading-relaxed">{courseDetail.description}</p>
        </div>

        {/* Caja de Acción */}
        <div className="bg-[#F8F9FA] border border-[#D1D5DB] rounded-2xl p-6 w-full md:w-80 space-y-4 shrink-0">
          <div className="text-center space-y-1">
            <span className="text-xs text-[#555861]">Inversión</span>
            <div className="text-3xl font-black text-[#2B2D33]">
              {Number(courseDetail.price) === 0 ? 'Gratis' : `${courseDetail.price} ${courseDetail.currency}`}
            </div>
          </div>

          {myCourses.some((c) => c.courseId === courseDetail.id) ? (
            <button
              onClick={() => enterClassroom(courseDetail.slug)}
              className="w-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold py-3 px-4 rounded-xl shadow-lg shadow-emerald-600/30 transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4" /> Ya estás inscrito: Entrar al Aula
            </button>
          ) : pendingOrders.some((o) => o.courseId === courseDetail.id) ? (
            <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-center space-y-2">
              <span className="text-xs font-bold text-amber-900 block">⚠️ Orden Pendiente de Pago</span>
              <p className="text-[11px] text-amber-800">
                Envía o actualiza tu comprobante para que un administrador valide tu acceso.
              </p>
              <button
                type="button"
                onClick={() => handleEnrollOrBuy(courseDetail.id, courseDetail.price)}
                className="w-full py-2 px-3 rounded-xl bg-[#F2412C] hover:bg-[#D93522] text-white text-xs font-bold transition cursor-pointer"
              >
                Subir / Ver Comprobante
              </button>
            </div>
          ) : (
            <button
              onClick={() => handleEnrollOrBuy(courseDetail.id, courseDetail.price)}
              className="w-full bg-[#F2412C] hover:bg-[#F5543F] text-white text-xs font-bold py-3 px-4 rounded-xl shadow-lg shadow-[#F2412C]/30 transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              {Number(courseDetail.price) === 0 ? 'Inscribirme Gratis Ahora' : 'Comprar Curso Ahora'}
            </button>
          )}
        </div>
      </div>

      {/* Temario de Módulos y Lecciones */}
      <div className="space-y-4">
        <h2 className="text-xl font-black text-[#2B2D33]">Temario del Curso</h2>
        <div className="space-y-3">
          {courseDetail.modules.map((m) => (
            <div key={m.id} className="bg-white border border-[#D1D5DB] rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-[#363940] flex items-center justify-center font-bold text-xs text-[#F2412C]">
                    {m.orderIndex}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#2B2D33]">{m.title}</h3>
                    {m.description && <p className="text-xs text-[#555861]">{m.description}</p>}
                  </div>
                </div>
                <span className="text-xs text-[#636870] font-medium">
                  {m.lessons.length} lección(es)
                </span>
              </div>

              <div className="pl-0 sm:pl-11 space-y-2 border-t border-[#E4E6EA] pt-3">
                {m.lessons.map((l) => (
                  <div
                    key={l.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs py-2 border-b last:border-b-0 border-[#F4F5F7] text-[#2B2D33]"
                  >
                    <div className="flex items-center gap-2 flex-wrap min-w-0">
                      <FileText className="w-3.5 h-3.5 text-[#636870] shrink-0" />
                      <span className="font-medium break-words">{l.title}</span>
                      {(l.previewAvailable || l.isFreePreview) && (
                        <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 border border-sky-200 text-[10px] font-black uppercase tracking-wider shrink-0">
                          Vista previa
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      {l.videoDurationSeconds && (
                        <span className="text-[#636870] font-mono text-[11px]">
                          {Math.floor(l.videoDurationSeconds / 60)}:{(l.videoDurationSeconds % 60).toString().padStart(2, '0')} min
                        </span>
                      )}
                      {l.previewAvailable && (
                        <button
                          type="button"
                          onClick={async () => {
                            setPreviewModal({
                              loading: true,
                              error: null,
                              courseTitle: courseDetail.title,
                              lessonTitle: l.title,
                              description: null,
                              providerRef: null,
                              durationSeconds: l.videoDurationSeconds,
                            });
                            try {
                              const res = await api(
                                `/api/courses/${courseDetail.slug}/lessons/${l.id}/preview`,
                              );
                              const data = await res.json();
                              if (!res.ok) {
                                throw new Error(data.message || 'No se pudo cargar la vista previa');
                              }
                              setPreviewModal({
                                loading: false,
                                error: null,
                                courseTitle: data.courseTitle || courseDetail.title,
                                lessonTitle: data.lesson.title,
                                description: data.lesson.description || null,
                                providerRef: data.lesson.video?.providerRef || null,
                                durationSeconds: data.lesson.video?.durationSeconds || null,
                              });
                            } catch (err: any) {
                              setPreviewModal((prev) =>
                                prev
                                  ? { ...prev, loading: false, error: err.message || 'Error al cargar vista previa' }
                                  : null,
                              );
                            }
                          }}
                          className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F2412C]/10 hover:bg-[#F2412C] text-[#F2412C] hover:text-white border border-[#F2412C]/30 font-bold text-[11px] transition cursor-pointer"
                        >
                          <PlayCircle className="w-3.5 h-3.5" />
                          <span>Ver vista previa</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  ) : null;

  // Pantalla de login a pantalla completa (sin sidebar) - Tarea A: cerrar sesión real
  if (isFullScreenLogin) {
    return (
      <div className="min-h-screen w-full bg-[#E4E6EA] text-[#2B2D33] flex flex-col justify-center items-center p-4 sm:p-6 font-sans selection:bg-[#F2412C] selection:text-white relative">
        {/* Toast Alert */}
        {toast && (
          <div
            className={`fixed bottom-6 right-6 z-50 max-w-md px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 border text-sm font-medium transition-all transform animate-bounce-subtle ${
              toast.type === 'success'
                ? 'bg-emerald-950/90 border-emerald-500/50 text-emerald-200'
                : toast.type === 'error'
                ? 'bg-rose-950/90 border-rose-500/50 text-rose-200'
                : 'bg-[#2D1210]/90 border-[#F2412C]/50 text-[#FAA99F]'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
            )}
            <span>{toast.text}</span>
          </div>
        )}

        {/* Aviso destacado: Sesión cerrada */}
        {sessionNotice && (
          <div className="w-full max-w-md mb-5 p-4 rounded-3xl bg-[#2B2D33] text-white border-2 border-[#F2412C] shadow-xl flex items-center justify-between gap-3 animate-fade-in">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#F2412C] flex items-center justify-center text-white shrink-0 shadow-sm">
                <LogOut className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-black text-white">{sessionNotice}</p>
                <p className="text-[11px] text-[#E4E6EA]/75 mt-0.5">
                  Tu sesión ha sido finalizada con éxito. Ningún dato anterior queda expuesto.
                </p>
              </div>
            </div>
            <button
              onClick={() => setSessionNotice(null)}
              className="text-[#9EA3AC] hover:text-white p-1.5 rounded-xl hover:bg-[#363940] transition cursor-pointer"
              title="Cerrar aviso"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Tarjeta de Inicio de Sesión a Pantalla Completa (Sin Sidebar) */}
        <div className="w-full max-w-md bg-white border border-[#D1D5DB] rounded-3xl p-6 sm:p-8 shadow-xl">
          {/* Logo y Encabezado */}
          <div className="flex flex-col items-center text-center mb-6">
            <div className="w-14 h-14 rounded-2xl bg-[#2B2D33] border-2 border-[#F2412C] flex items-center justify-center text-white mb-3 shadow-sm">
              <GraduationCap className="w-7 h-7 text-[#F2412C]" />
            </div>
            <h1 className="text-xl font-black text-[#2B2D33] tracking-tight">EducaSuite 360</h1>
            <p className="text-xs text-[#636870] mt-1">
              {authMode === 'login'
                ? 'Ingresa tus credenciales para acceder a tus cursos y progreso'
                : 'Crea tu cuenta para comenzar a aprender con certificación'}
            </p>
          </div>

          {/* Accesos Rápidos para Demo — solo en desarrollo */}
          {import.meta.env.DEV && (
            <div className="mb-6 p-3 bg-[#E4E6EA]/60 rounded-2xl border border-[#D1D5DB]">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#636870] mb-2 text-center">
                Accesos Rápidos Demo
              </p>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickLogin('estudiante@demo.com', 'Estudiante2024!')}
                  className="py-2 px-2 bg-white hover:bg-[#E4E6EA] border border-[#D1D5DB] rounded-xl text-[11px] font-bold text-[#2B2D33] transition cursor-pointer text-center"
                >
                  Estudiante
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickLogin('docente@demo.com', 'Docente2024!')}
                  className="py-2 px-2 bg-white hover:bg-[#E4E6EA] border border-[#D1D5DB] rounded-xl text-[11px] font-bold text-[#2B2D33] transition cursor-pointer text-center"
                >
                  Docente
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickLogin('admin@demo.com', 'Admin2024!')}
                  className="py-2 px-2 bg-white hover:bg-[#E4E6EA] border border-[#D1D5DB] rounded-xl text-[11px] font-bold text-[#2B2D33] transition cursor-pointer text-center"
                >
                  Admin
                </button>
              </div>
            </div>
          )}

          {/* Mensaje de error / éxito de Auth */}
          {authMsg && (
            <div
              className={`p-3 rounded-2xl text-xs font-semibold mb-4 border flex items-center gap-2 ${
                authMsg.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{authMsg.text}</span>
            </div>
          )}

          {/* Formulario */}
          <form onSubmit={authMode === 'login' ? handleLogin : handleRegister} className="space-y-4">
            {authMode === 'register' && (
              <div>
                <label className="text-xs font-bold text-[#2B2D33] block mb-1.5">Nombre Completo</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ej. María Elena Condori"
                  className="w-full bg-[#E4E6EA]/40 text-[#2B2D33] text-xs font-medium rounded-xl p-3 border border-[#D1D5DB] focus:outline-none focus:ring-2 focus:ring-[#F2412C] focus:bg-white transition"
                />
              </div>
            )}

            <div>
              <label className="text-xs font-bold text-[#2B2D33] block mb-1.5">Correo Electrónico</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ejemplo@demo.com"
                className="w-full bg-[#E4E6EA]/40 text-[#2B2D33] text-xs font-medium rounded-xl p-3 border border-[#D1D5DB] focus:outline-none focus:ring-2 focus:ring-[#F2412C] focus:bg-white transition"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-[#2B2D33]">Contraseña</label>
                {authMode === 'login' && (
                  <button
                    type="button"
                    onClick={() => navigateToAuthRecovery('forgot')}
                    className="text-[11px] font-bold text-[#F2412C] hover:underline cursor-pointer"
                  >
                    ¿Olvidaste tu clave?
                  </button>
                )}
              </div>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full bg-[#E4E6EA]/40 text-[#2B2D33] text-xs font-medium rounded-xl p-3 border border-[#D1D5DB] focus:outline-none focus:ring-2 focus:ring-[#F2412C] focus:bg-white transition"
              />
            </div>

            {authMode === 'register' && (
              <label className="flex items-start gap-2.5 text-xs text-[#555861] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={acceptedLegal}
                  onChange={(e) => setAcceptedLegal(e.target.checked)}
                  className="mt-0.5 rounded border-[#D1D5DB] text-[#F2412C] focus:ring-[#F2412C]"
                />
                <span>
                  Acepto los{' '}
                  <a
                    href="/terminos"
                    target="_blank"
                    rel="noreferrer"
                    className="font-bold text-[#F2412C] hover:underline"
                  >
                    términos y condiciones
                  </a>{' '}
                  y la{' '}
                  <a
                    href="/privacidad"
                    target="_blank"
                    rel="noreferrer"
                    className="font-bold text-[#F2412C] hover:underline"
                  >
                    política de privacidad
                  </a>
                  .
                </span>
              </label>
            )}

            <button
              type="submit"
              className="w-full py-3 bg-[#F2412C] hover:bg-[#d4321e] text-white rounded-xl font-bold text-xs shadow-md shadow-[#F2412C]/20 transition cursor-pointer flex items-center justify-center gap-2 mt-2"
            >
              <LogIn className="w-4 h-4" />
              <span>{authMode === 'login' ? 'Entrar a la Plataforma' : 'Crear mi Cuenta'}</span>
            </button>
          </form>

          {/* Continuar con Google (Login y Registro) */}
          <div className="mt-4 space-y-3">
            {pendingGoogleToken ? (
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 space-y-3 text-xs">
                <p className="font-bold text-amber-950">
                  Primera vez con Google: acepta las políticas para completar tu acceso.
                </p>
                <label className="flex items-start gap-2 text-[#2B2D33] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pendingGoogleLegalChecked}
                    onChange={(e) => setPendingGoogleLegalChecked(e.target.checked)}
                    className="mt-0.5 rounded border-[#D1D5DB] text-[#F2412C]"
                  />
                  <span>
                    Acepto los{' '}
                    <a href="/terminos" target="_blank" rel="noreferrer" className="font-bold text-[#F2412C] underline">
                      términos
                    </a>{' '}
                    y la{' '}
                    <a href="/privacidad" target="_blank" rel="noreferrer" className="font-bold text-[#F2412C] underline">
                      política de privacidad
                    </a>
                    .
                  </span>
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={!pendingGoogleLegalChecked}
                    onClick={() => handleGoogleLogin(pendingGoogleToken, true)}
                    className="flex-1 py-2 px-3 rounded-xl bg-[#F2412C] hover:bg-[#d4321e] disabled:opacity-50 text-white font-bold transition cursor-pointer"
                  >
                    Aceptar y continuar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingGoogleToken(null);
                      setPendingGoogleLegalChecked(false);
                    }}
                    className="px-3 py-2 rounded-xl bg-white border border-[#D1D5DB] text-[#555861] font-bold cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            ) : (
              <GoogleAuthButton onCredential={handleGoogleLogin} />
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-[11px] text-[#636870]">
            <a href="/terminos" onClick={(e) => { e.preventDefault(); navigateToLegalPage('terminos'); }} className="hover:underline">Términos</a>
            <span>•</span>
            <a href="/privacidad" onClick={(e) => { e.preventDefault(); navigateToLegalPage('privacidad'); }} className="hover:underline">Privacidad</a>
            <span>•</span>
            <a href="/reembolsos" onClick={(e) => { e.preventDefault(); navigateToLegalPage('reembolsos'); }} className="hover:underline">Reembolsos</a>
          </div>

          {/* Alternar entre login / registro y salir al catálogo */}
          <div className="mt-5 pt-4 border-t border-[#E4E6EA] text-center space-y-3">
            <button
              type="button"
              onClick={() => {
                setAuthMode(authMode === 'login' ? 'register' : 'login');
                setAuthMsg(null);
              }}
              className="text-xs text-[#636870] hover:text-[#2B2D33] font-bold cursor-pointer"
            >
              {authMode === 'login'
                ? '¿No tienes cuenta? Regístrate aquí'
                : '¿Ya tienes una cuenta? Inicia sesión'}
            </button>

            <div className="flex items-center justify-center gap-4">
              <button
                type="button"
                onClick={() => {
                  setIsFullScreenLogin(false);
                  setSessionNotice(null);
                  setActiveTab('landing');
                }}
                className="text-xs text-[#9EA3AC] hover:text-[#636870] font-medium underline cursor-pointer"
              >
                Ir a la página principal
              </button>
              <span className="text-[#D1D5DB]">•</span>
              <button
                type="button"
                onClick={() => {
                  setIsFullScreenLogin(false);
                  setSessionNotice(null);
                  setActiveTab('catalog');
                }}
                className="text-xs text-[#9EA3AC] hover:text-[#636870] font-medium underline cursor-pointer"
              >
                Explorar catálogo
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#E4E6EA] text-[#2B2D33] flex flex-col font-sans selection:bg-[#F2412C] selection:text-white">
      {/* Toast Alert */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 max-w-md px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 border text-sm font-medium transition-all transform animate-bounce-subtle ${
            toast.type === 'success'
              ? 'bg-emerald-950/90 border-emerald-500/50 text-emerald-200'
              : toast.type === 'error'
              ? 'bg-rose-950/90 border-rose-500/50 text-rose-200'
              : 'bg-[#2D1210]/90 border-[#F2412C]/50 text-[#FAA99F]'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {authRecoveryRoute ? (
        <div className="flex-1 flex flex-col min-w-0">
          <PublicHeader
            activeTab="landing"
            onNavigate={(tab) => {
              exitAuthRecovery(false);
              setActiveTab(tab);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenLogin={() => exitAuthRecovery(true)}
            onOpenRegister={() => {
              exitAuthRecovery(false);
              setAuthMode('register');
              setAuthMsg(null);
              setAuthModalOpen(true);
            }}
            onOpenVerify={(code) => {
              if (code) setVerifyCertificateCode(code);
              setIsVerifyModalOpen(true);
            }}
          />

          <main className="flex-1">
            <AuthRecoveryView
              mode={authRecoveryRoute}
              initialToken={recoveryToken}
              onBackToLogin={() => exitAuthRecovery(true)}
              onGoHome={() => exitAuthRecovery(false)}
            />
          </main>

          <PublicFooter
            onNavigate={(tab) => {
              exitAuthRecovery(false);
              setActiveTab(tab);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenLogin={() => exitAuthRecovery(true)}
            onOpenRegister={() => {
              exitAuthRecovery(false);
              setAuthMode('register');
              setAuthMsg(null);
              setAuthModalOpen(true);
            }}
            onOpenVerify={(code) => {
              if (code) setVerifyCertificateCode(code);
              setIsVerifyModalOpen(true);
            }}
            onNavigateLegal={(doc) => navigateToLegalPage(doc)}
          />
        </div>
      ) : legalRoute ? (
        <div className="flex-1 flex flex-col min-w-0">
          <PublicHeader
            activeTab="landing"
            onNavigate={(tab) => {
              exitLegalPage();
              setActiveTab(tab);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenLogin={() => {
              exitLegalPage();
              setAuthMode('login');
              setAuthMsg(null);
              setAuthModalOpen(true);
            }}
            onOpenRegister={() => {
              exitLegalPage();
              setAuthMode('register');
              setAuthMsg(null);
              setAuthModalOpen(true);
            }}
            onOpenVerify={(code) => {
              if (code) setVerifyCertificateCode(code);
              setIsVerifyModalOpen(true);
            }}
          />

          <main className="flex-1">
            <LegalPageView
              docKey={legalRoute}
              onNavigateLegal={(doc) => navigateToLegalPage(doc)}
              onBack={exitLegalPage}
            />
          </main>

          <PublicFooter
            onNavigate={(tab) => {
              exitLegalPage();
              setActiveTab(tab);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenLogin={() => {
              exitLegalPage();
              setAuthMode('login');
              setAuthMsg(null);
              setAuthModalOpen(true);
            }}
            onOpenRegister={() => {
              exitLegalPage();
              setAuthMode('register');
              setAuthMsg(null);
              setAuthModalOpen(true);
            }}
            onOpenVerify={(code) => {
              if (code) setVerifyCertificateCode(code);
              setIsVerifyModalOpen(true);
            }}
            onNavigateLegal={(doc) => navigateToLegalPage(doc)}
          />
        </div>
      ) : !currentUser ? (
        /* ============================================================== */
        /* LAYOUT PÚBLICO (SIN SESIÓN): INICIO PÚBLICO / CATÁLOGO / DETALLE */
        /* ============================================================== */
        <div className="flex-1 flex flex-col min-w-0">
          <PublicHeader
            activeTab={activeTab === 'catalog' || activeTab === 'course-detail' ? activeTab : 'landing'}
            onNavigate={(tab) => {
              setActiveTab(tab);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenLogin={() => {
              setAuthMode('login');
              setAuthMsg(null);
              setAuthModalOpen(true);
            }}
            onOpenRegister={() => {
              setAuthMode('register');
              setAuthMsg(null);
              setAuthModalOpen(true);
            }}
            onOpenVerify={(code) => {
              if (code) setVerifyCertificateCode(code);
              setIsVerifyModalOpen(true);
            }}
          />

          {activeTab === 'catalog' ? (
            <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
              {catalogViewContent}
            </main>
          ) : activeTab === 'course-detail' && courseDetail ? (
            <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
              {courseDetailViewContent}
            </main>
          ) : (
            <PublicLandingView
              courses={catalog}
              isLoadingCourses={isCatalogLoading}
              coursesError={catalogError}
              onRetryCourses={() => loadCatalog(catalogSearch, catalogPriceFilter)}
              onGoCatalog={() => {
                setActiveTab('catalog');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onViewCourse={(slug) => loadCourseDetail(slug)}
              onEnrollOrBuy={(courseId, price) => handleEnrollOrBuy(courseId, price)}
              onOpenLogin={() => {
                setAuthMode('login');
                setAuthMsg(null);
                setAuthModalOpen(true);
              }}
              onOpenRegister={() => {
                setAuthMode('register');
                setAuthMsg(null);
                setAuthModalOpen(true);
              }}
              onOpenVerify={(code) => {
                if (code) setVerifyCertificateCode(code);
                setIsVerifyModalOpen(true);
              }}
            />
          )}

          <PublicFooter
            onNavigate={(tab) => {
              setActiveTab(tab);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenLogin={() => {
              setAuthMode('login');
              setAuthMsg(null);
              setAuthModalOpen(true);
            }}
            onOpenRegister={() => {
              setAuthMode('register');
              setAuthMsg(null);
              setAuthModalOpen(true);
            }}
            onOpenVerify={(code) => {
              if (code) setVerifyCertificateCode(code);
              setIsVerifyModalOpen(true);
            }}
            onNavigateLegal={(doc) => navigateToLegalPage(doc)}
          />
        </div>
      ) : (
        /* ============================================================== */
        /* LAYOUT AUTENTICADO CON SIDEBAR                                 */
        /* ============================================================== */
        <>
          <Sidebar
            currentUser={currentUser}
            activeTab={activeTab}
            adminTab={adminSubTab}
            isCreatingCourse={isWizardOpenInTeacherView || activeTab === 'create-course'}
            hasActiveClassroom={Boolean(classroomData)}
            onNavigate={(tab, aTab) => {
              if (aTab) {
                setAdminSubTab(aTab);
              }
              if (tab === 'my-courses') {
                loadMyCourses();
              } else if (tab === 'my-orders') {
                loadMyOrders();
              }
              setActiveTab(tab);
              setIsMobileMenuOpen(false);
            }}
            onCreateCourse={handleCreateCourseFromSidebar}
            onOpenAuth={() => {
              setAuthMode('login');
              setAuthModalOpen(true);
              setIsMobileMenuOpen(false);
            }}
            onLogout={handleLogout}
            isOpenMobile={isMobileMenuOpen}
            onCloseMobile={() => setIsMobileMenuOpen(false)}
            onOpenVerify={() => setIsVerifyModalOpen(true)}
          />

          {/* Contenedor Principal (con padding izquierdo en Desktop para el Sidebar) */}
          <div className="flex-1 flex flex-col min-w-0 md:pl-64">
            {/* Barra superior unificada (móvil + escritorio) con campana de notificaciones */}
            <header className="sticky top-0 z-30 bg-[#2B2D33] md:bg-white/95 md:backdrop-blur-md border-b border-[#363940] md:border-[#E4E6EA] px-4 md:px-8 py-3 flex items-center justify-between gap-4">
              {/* Izquierda móvil */}
              <div className="flex md:hidden items-center gap-3 min-w-0">
                <button
                  data-tour="mobile-menu-btn"
                  onClick={() => setIsMobileMenuOpen(true)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#363940] text-white hover:bg-[#40444B] transition cursor-pointer shrink-0"
                  aria-label="Abrir menú"
                >
                  <Menu className="w-5 h-5" />
                </button>
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-[#F2412C] flex items-center justify-center text-white shrink-0">
                    <GraduationCap className="w-4 h-4" />
                  </div>
                  <span className="font-black text-white text-base truncate">EducaSuite 360</span>
                </div>
              </div>

              {/* Izquierda escritorio */}
              <div className="hidden md:flex items-center gap-3 min-w-0">
                <h2 className="text-sm font-black text-[#2B2D33] truncate">
                  {getHeaderSectionTitle()}
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-[#F4F5F7] text-[#555861] border border-[#E4E6EA] shrink-0">
                  {currentUser.role === 'superadmin' || currentUser.role === 'admin'
                    ? 'Administrador'
                    : currentUser.role === 'docente' || currentUser.role === 'teacher'
                      ? 'Docente'
                      : 'Estudiante'}
                </span>
              </div>

              {/* Derecha: Campana de notificaciones y acceso al perfil */}
              <div className="flex items-center gap-2.5 shrink-0">
                <NotificationBell
                  currentUser={currentUser}
                  variant="adaptive"
                  onNavigateNotification={handleNavigateNotification}
                  showToast={showToast}
                />

                <button
                  type="button"
                  onClick={() => setActiveTab('profile')}
                  title="Mi Perfil"
                  className="flex items-center gap-2.5 pl-1.5 pr-1.5 md:pr-3 py-1 rounded-xl bg-[#363940] md:bg-[#F4F5F7] hover:bg-[#40444B] md:hover:bg-[#E4E6EA] border border-white/10 md:border-[#D1D5DB]/80 transition cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-lg bg-[#F2412C] flex items-center justify-center text-white font-black text-xs shrink-0">
                    {currentUser.fullName ? currentUser.fullName.charAt(0).toUpperCase() : 'U'}
                  </div>
                  <span className="hidden md:inline text-xs font-bold text-[#2B2D33] max-w-[140px] truncate">
                    {currentUser.fullName || currentUser.email}
                  </span>
                </button>
              </div>
            </header>

            {/* CONTENIDO PRINCIPAL POR VISTA */}
            <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
              {/* VISTA 1: CATÁLOGO DE CURSOS (ATRACTIVO V3.0) */}
              {activeTab === 'catalog' && (currentUser.role === 'estudiante' || currentUser.role === 'student') && catalogViewContent}

              {/* VISTA 2: DETALLE DEL CURSO Y TEMARIO */}
              {activeTab === 'course-detail' && courseDetail && (currentUser.role === 'estudiante' || currentUser.role === 'student') && courseDetailViewContent}

              {/* VISTA: CHECKOUT Y DATOS DE FACTURACIÓN */}
              {activeTab === 'checkout' && checkoutContext && currentUser && (
                <CheckoutView
                  course={checkoutContext.course}
                  existingOrder={checkoutContext.existingOrder}
                  currentUser={currentUser}
                  onBack={() => setActiveTab(checkoutContext.returnTab)}
                  onSuccessToOrders={() => {
                    loadMyOrders();
                    setActiveTab('my-orders');
                  }}
                  onBackToCatalog={() => {
                    loadMyOrders();
                    setActiveTab('catalog');
                  }}
                  showToast={showToast}
                />
              )}

        {/* VISTA: PANEL DE INICIO POR ROL (ESTUDIANTE / DOCENTE / ADMIN) */}
        {activeTab === 'home' && currentUser && (
          <DashboardHomeView
            currentUser={currentUser}
            onNavigate={(tab, subTab) => {
              if (tab === 'admin' && subTab) {
                setAdminSubTab(subTab as any);
              }
              setActiveTab(tab as any);
            }}
            onEnterCourse={(slug) => {
              enterClassroom(slug);
            }}
            showToast={showToast}
          />
        )}

        {/* VISTA: MIS CURSOS (ESTUDIANTE) */}
        {activeTab === 'my-courses' && currentUser && (currentUser.role === 'estudiante' || currentUser.role === 'student') && (
          <div className="space-y-8 animate-fade-in">
            <div>
              <h1 className="text-2xl font-black text-[#2B2D33]">Mis Cursos</h1>
              <p className="text-xs text-[#555861]">Continúa con tus capacitaciones y revisa tu avance en tiempo real</p>
            </div>

            {renderEnrolledCourseCards(myCourses)}
          </div>
        )}

        {/* VISTA: MIS CERTIFICADOS (ESTUDIANTE) */}
        {activeTab === 'my-certificates' && currentUser && (currentUser.role === 'estudiante' || currentUser.role === 'student') && (
          <StudentCertificatesView
            onOpenCertificateModal={(enrollmentId, cert) => {
              setSelectedCertificateEnrollmentId(enrollmentId);
              setSelectedInitialCertificate(cert ?? null);
              setIsCertificateModalOpen(true);
            }}
            onOpenVerifyModal={(code) => {
              setVerifyCertificateCode(code);
              setIsVerifyModalOpen(true);
            }}
            onNavigateToCourses={() => setActiveTab('my-courses')}
            showToast={showToast}
          />
        )}

        {/* VISTA: MI PERFIL (TODOS LOS ROLES AUTENTICADOS) */}
        {activeTab === 'profile' && currentUser && (
          <UserProfileView
            showToast={showToast}
            onProfileUpdated={checkAuth}
            onStartTour={() => {
              setActiveTab('home');
              window.setTimeout(() => setIsTourOpen(true), 320);
            }}
          />
        )}

        {/* VISTA: MIS PAGOS (ESTUDIANTE) */}
        {activeTab === 'my-orders' && currentUser && (currentUser.role === 'estudiante' || currentUser.role === 'student') && (
          <div className="space-y-6 animate-fade-in">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-black text-[#2B2D33]">Mis Pagos</h1>
                <p className="text-xs text-[#555861]">Historial de compras, transferencias y comprobantes reportados</p>
              </div>
              <button
                onClick={loadMyOrders}
                className="min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-2 px-4 py-2 bg-white hover:bg-slate-100 text-[#2B2D33] text-xs font-bold rounded-xl border border-[#D1D5DB] transition cursor-pointer self-start sm:self-auto"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Actualizar</span>
              </button>
            </div>

            {isMyOrdersLoading ? (
              <LoadingSkeleton variant="table" count={4} />
            ) : myOrdersError ? (
              <ErrorState
                title="No se pudo cargar tu historial de pagos"
                message={myOrdersError}
                onRetry={loadMyOrders}
              />
            ) : myOrders.length === 0 ? (
              <EmptyState
                icon={<CreditCard className="w-8 h-8" />}
                title="No tienes órdenes de pago"
                description="Al adquirir cursos de pago o registrar transferencias bancarias, podrás hacer seguimiento a tus comprobantes desde esta sección."
                action={{
                  label: 'Explorar Catálogo',
                  icon: <BookOpen className="w-4 h-4" />,
                  onClick: () => setActiveTab('catalog'),
                }}
              />
            ) : (
              <>
                {/* Vista Móvil en Tarjetas (< 768px) */}
                <div className="md:hidden space-y-3">
                  {myOrders.map((order) => {
                    const isPending = order.status === 'pending';
                    const isPaid = order.status === 'paid' || order.status === 'completed';
                    const isRejected = order.status === 'rejected' || order.status === 'failed';
                    const isRefunded = order.status === 'refunded';
                    const catalogMatch = catalog.find((c) => c.id === Number(order.courseId));

                    return (
                      <div
                        key={`card-${order.id}`}
                        className="bg-white border border-[#D1D5DB] rounded-2xl p-4 shadow-xs space-y-3 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono font-black text-[#2B2D33]">#{order.id}</span>
                              {isPaid && order.saleNumber && (
                                <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black">
                                  VTA-{String(order.saleNumber).padStart(6, '0')}
                                </span>
                              )}
                            </div>
                            <h3 className="font-bold text-[#2B2D33] mt-1 line-clamp-2">
                              {order.courseTitle || order.courseSlug || `Curso #${order.courseId}`}
                            </h3>
                          </div>
                          <span className="font-black text-[#2B2D33] shrink-0">
                            {order.amount} {order.currency || 'BOB'}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] text-[#555861]">
                          <span>
                            {order.createdAt ? new Date(order.createdAt).toLocaleDateString() : '—'}
                          </span>
                          {isPending ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-amber-100 text-amber-900 border border-amber-300">
                              <Clock className="w-3 h-3 text-amber-600" />
                              Pendiente
                            </span>
                          ) : isPaid ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-900 border border-emerald-300">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              Aprobado
                            </span>
                          ) : isRejected ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-rose-100 text-rose-900 border border-rose-300">
                              <AlertCircle className="w-3 h-3 text-rose-600" />
                              Rechazado
                            </span>
                          ) : isRefunded ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-purple-100 text-purple-900 border border-purple-300">
                              <RotateCcw className="w-3 h-3 text-purple-600" />
                              Reembolsado
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#E4E6EA] text-[#555861]">
                              {order.status}
                            </span>
                          )}
                        </div>

                        {(order.billingNit || order.billingName) && (
                          <div className="bg-[#F8F9FA] rounded-xl px-3 py-2 border border-[#E4E6EA] text-[11px]">
                            <span className="font-bold text-[#2B2D33]">
                              {order.billingName || 'Sin razón social'}
                            </span>
                            {order.billingNit && (
                              <span className="text-[#555861] font-mono ml-2">NIT/CI: {order.billingNit}</span>
                            )}
                          </div>
                        )}

                        {isRefunded && order.refundReason && (
                          <p className="text-[11px] text-[#555861] bg-purple-50 border border-purple-200 rounded-xl px-3 py-2">
                            {order.refundReason}
                          </p>
                        )}

                        <div className="flex flex-col gap-2 pt-1">
                          {order.receiptUrl && (
                            <button
                              type="button"
                              onClick={() => setSelectedReceiptUrl(order.receiptUrl)}
                              className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-[#2B2D33] hover:text-white text-[#2B2D33] font-bold text-xs border border-[#D1D5DB] transition cursor-pointer"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>Ver Comprobante</span>
                            </button>
                          )}

                          {isPaid && (
                            <button
                              type="button"
                              onClick={() => setSelectedSaleReceiptOrderId(Number(order.id))}
                              className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition cursor-pointer"
                            >
                              <FileDown className="w-4 h-4" />
                              <span>Descargar Recibo</span>
                            </button>
                          )}

                          {order.invoiceNumber && order.invoiceStatus === 'emitida' && order.invoiceFileUrl && (
                            <button
                              type="button"
                              onClick={() => {
                                if (String(order.invoiceFileUrl).startsWith('http')) {
                                  window.open(order.invoiceFileUrl, '_blank', 'noopener,noreferrer');
                                } else {
                                  setSelectedReceiptUrl(order.invoiceFileUrl);
                                }
                              }}
                              className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#2B2D33] hover:bg-[#1E2024] text-white font-bold text-xs shadow-xs transition cursor-pointer"
                            >
                              <FileText className="w-4 h-4" />
                              <span>Factura #{order.invoiceNumber}</span>
                            </button>
                          )}

                          {order.invoiceNumber && order.invoiceStatus === 'anulada' && (
                            <span
                              title={order.invoiceVoidReason || undefined}
                              className="w-full text-center px-3 py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-bold line-through"
                            >
                              Factura #{order.invoiceNumber} (Anulada)
                            </span>
                          )}

                          {isPending && (
                            <button
                              type="button"
                              onClick={() =>
                                openCheckoutForCourse(
                                  {
                                    id: Number(order.courseId),
                                    title: order.courseTitle || `Curso #${order.courseId}`,
                                    slug: order.courseSlug || catalogMatch?.slug || '',
                                    description: catalogMatch?.description,
                                    thumbnailUrl: catalogMatch?.thumbnailUrl,
                                    price: String(order.amount),
                                    currency: order.currency || 'BOB',
                                  },
                                  {
                                    id: Number(order.id),
                                    courseId: Number(order.courseId),
                                    amount: String(order.amount),
                                    currency: order.currency || 'BOB',
                                    status: order.status,
                                    receiptUrl: order.receiptUrl,
                                    billingNit: order.billingNit,
                                    billingName: order.billingName,
                                  },
                                  'my-orders',
                                )
                              }
                              className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#F2412C] hover:bg-[#D93522] text-white font-bold text-xs transition cursor-pointer"
                            >
                              <span>{order.receiptUrl ? 'Actualizar Comprobante' : 'Subir Comprobante'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Vista Escritorio en Tabla (>= 768px) */}
                <div className="hidden md:block bg-white border border-[#D1D5DB] rounded-3xl overflow-hidden shadow-xs">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                    <thead className="bg-[#F8F9FA] border-b border-[#D1D5DB] text-[#555861] uppercase tracking-wider text-[10px] font-black">
                      <tr>
                        <th className="py-3.5 px-4 sm:px-6">Nº Orden</th>
                        <th className="py-3.5 px-4">Curso</th>
                        <th className="py-3.5 px-4">Facturación</th>
                        <th className="py-3.5 px-4">Monto</th>
                        <th className="py-3.5 px-4">Estado</th>
                        <th className="py-3.5 px-4">Fecha</th>
                        <th className="py-3.5 px-4 text-center">Comprobante</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4E6EA] font-medium text-[#2B2D33]">
                      {myOrders.map((order) => {
                        const isPending = order.status === 'pending';
                        const isPaid = order.status === 'paid' || order.status === 'completed';
                        const isRejected = order.status === 'rejected' || order.status === 'failed';
                        const isRefunded = order.status === 'refunded';
                        const catalogMatch = catalog.find((c) => c.id === Number(order.courseId));

                        return (
                          <tr key={order.id} className="hover:bg-slate-50/70 transition">
                            <td className="py-4 px-4 sm:px-6 font-mono font-bold text-[#2B2D33]">
                              <div>#{order.id}</div>
                              {isPaid && order.saleNumber && (
                                <span className="inline-block mt-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black">
                                  VTA-{String(order.saleNumber).padStart(6, '0')}
                                </span>
                              )}
                            </td>
                            <td className="py-4 px-4">
                              <div className="font-bold text-[#2B2D33] line-clamp-1 max-w-xs">
                                {order.courseTitle || order.courseSlug || `Curso #${order.courseId}`}
                              </div>
                            </td>
                            <td className="py-4 px-4 text-[11px]">
                              {order.billingNit || order.billingName ? (
                                <div>
                                  <p className="font-bold text-[#2B2D33] truncate max-w-[150px]">
                                    {order.billingName || 'Sin razón social'}
                                  </p>
                                  {order.billingNit && (
                                    <p className="text-[#555861] font-mono">NIT/CI: {order.billingNit}</p>
                                  )}
                                </div>
                              ) : (
                                <span className="text-[#9EA3AC] italic">Opcional no registrada</span>
                              )}
                            </td>
                            <td className="py-4 px-4 font-black text-[#2B2D33]">
                              {order.amount} {order.currency || 'BOB'}
                            </td>
                            <td className="py-4 px-4">
                              {isPending ? (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300">
                                  <Clock className="w-3 h-3 text-amber-600" />
                                  Pendiente
                                </span>
                              ) : isPaid ? (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-900 border border-emerald-300">
                                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                  Aprobado
                                </span>
                              ) : isRejected ? (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-rose-100 text-rose-900 border border-rose-300">
                                  <AlertCircle className="w-3 h-3 text-rose-600" />
                                  Rechazado
                                </span>
                              ) : isRefunded ? (
                                <div className="space-y-1">
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-purple-100 text-purple-900 border border-purple-300">
                                    <RotateCcw className="w-3 h-3 text-purple-600" />
                                    Reembolsado
                                  </span>
                                  {order.refundReason && (
                                    <p className="text-[10px] text-[#555861] max-w-[200px]">
                                      {order.refundReason}
                                    </p>
                                  )}
                                </div>
                              ) : (
                                <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#E4E6EA] text-[#555861]">
                                  {order.status}
                                </span>
                              )}
                            </td>
                            <td className="py-4 px-4 text-[#555861] text-[11px]">
                              {order.createdAt ? new Date(order.createdAt).toLocaleDateString() : '—'}
                            </td>
                            <td className="py-4 px-4 text-center">
                              <div className="inline-flex items-center gap-2 flex-wrap justify-center">
                                {order.receiptUrl ? (
                                  <button
                                    onClick={() => setSelectedReceiptUrl(order.receiptUrl)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-[#2B2D33] hover:text-white text-[#2B2D33] font-bold text-[11px] border border-[#D1D5DB] transition cursor-pointer"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                    <span>Ver Comprobante</span>
                                  </button>
                                ) : !isPending && !isPaid ? (
                                  <span className="text-[#9EA3AC] text-[11px] italic">Sin comprobante</span>
                                ) : null}

                                {isPaid && (
                                  <button
                                    type="button"
                                    onClick={() => setSelectedSaleReceiptOrderId(Number(order.id))}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] shadow-xs transition cursor-pointer"
                                  >
                                    <FileDown className="w-3.5 h-3.5" />
                                    <span>Descargar Recibo</span>
                                  </button>
                                )}

                                {order.invoiceNumber && order.invoiceStatus === 'emitida' && order.invoiceFileUrl && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (String(order.invoiceFileUrl).startsWith('http')) {
                                        window.open(order.invoiceFileUrl, '_blank', 'noopener,noreferrer');
                                      } else {
                                        setSelectedReceiptUrl(order.invoiceFileUrl);
                                      }
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#2B2D33] hover:bg-[#1E2024] text-white font-bold text-[11px] shadow-xs transition cursor-pointer"
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                    <span>Factura #{order.invoiceNumber}</span>
                                  </button>
                                )}

                                {order.invoiceNumber && order.invoiceStatus === 'anulada' && (
                                  <span
                                    title={order.invoiceVoidReason || undefined}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold line-through"
                                  >
                                    Factura #{order.invoiceNumber} (Anulada)
                                  </span>
                                )}

                                {isPending && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openCheckoutForCourse(
                                        {
                                          id: Number(order.courseId),
                                          title: order.courseTitle || `Curso #${order.courseId}`,
                                          slug: order.courseSlug || catalogMatch?.slug || '',
                                          description: catalogMatch?.description,
                                          thumbnailUrl: catalogMatch?.thumbnailUrl,
                                          price: String(order.amount),
                                          currency: order.currency || 'BOB',
                                        },
                                        {
                                          id: Number(order.id),
                                          courseId: Number(order.courseId),
                                          amount: String(order.amount),
                                          currency: order.currency || 'BOB',
                                          status: order.status,
                                          receiptUrl: order.receiptUrl,
                                          billingNit: order.billingNit,
                                          billingName: order.billingName,
                                        },
                                        'my-orders',
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F2412C] hover:bg-[#D93522] text-white font-bold text-[11px] transition cursor-pointer"
                                  >
                                    <span>{order.receiptUrl ? 'Actualizar' : 'Subir Comprobante'}</span>
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* VISTA: DOCENTE (MIS CURSOS CREADOS Y CREAR CURSO) */}
        {(activeTab === 'teacher-courses' || activeTab === 'create-course') && currentUser && (currentUser.role === 'docente' || currentUser.role === 'teacher') && (
          <div className="space-y-6 animate-fade-in">
            <TeacherCoursesView
              currentUser={currentUser}
              onViewAsStudent={loadCourseDetail}
              showToast={showToast}
              openCreateTrigger={createCourseTrigger}
              onWizardStateChange={(isOpen) => {
                setIsWizardOpenInTeacherView(isOpen);
                if (!isOpen && activeTab === 'create-course') {
                  setActiveTab('teacher-courses');
                }
              }}
            />
          </div>
        )}

        {/* VISTA 4: AULA VIRTUAL CON PROGRESO VISIBLE (V2.3) */}
        {activeTab === 'classroom' && classroomData && (
          <div className="space-y-6 animate-fade-in">
            {/* Header del Aula con Progreso Total y Posible Insignia de Finalización */}
            {(() => {
              const isCourseCompleted =
                classroomData.enrollment.status === 'completed' ||
                (classroomData.overallProgress.totalLessons > 0 &&
                  classroomData.overallProgress.completedLessons >= classroomData.overallProgress.totalLessons);

              return (
                <div className="bg-white border border-[#D1D5DB] rounded-3xl p-6 shadow-xs space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#F2412C] bg-[#F2412C]/10 px-2.5 py-0.5 rounded border border-[#F2412C]/20">
                          Aula Virtual
                        </span>
                        {isCourseCompleted && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded border border-emerald-300">
                            <Award className="w-3.5 h-3.5 text-emerald-600" /> Insignia: Curso Completado
                          </span>
                        )}
                      </div>
                      <h1 className="text-2xl font-black text-[#2B2D33] mt-1">
                        {classroomData.course.title}
                      </h1>
                    </div>

                    {/* Resumen numérico de progreso total */}
                    <div className="flex items-center gap-4 self-start md:self-auto">
                      <div className="text-right">
                        <span className="text-xs text-[#555861] font-medium">Progreso Total</span>
                        <div className="text-2xl font-black text-[#2B2D33]">
                          {classroomData.overallProgress.percentage}%
                        </div>
                      </div>
                      <div className="px-3.5 py-2 rounded-xl bg-[#F8F9FA] border border-[#D1D5DB] text-xs font-bold text-[#2B2D33]">
                        {classroomData.overallProgress.completedLessons} de {classroomData.overallProgress.totalLessons} lecciones
                      </div>
                    </div>
                  </div>

                  {/* Barra de progreso total del curso */}
                  <div className="space-y-1.5">
                    <div className="w-full bg-[#E4E6EA] h-3 rounded-full overflow-hidden shadow-inner">
                      <div
                        className={`h-full rounded-full transition-all duration-700 ease-out ${
                          isCourseCompleted ? 'bg-gradient-to-r from-emerald-500 to-teal-500' : 'bg-[#F2412C]'
                        }`}
                        style={{ width: `${Math.max(classroomData.overallProgress.percentage, 2)}%` }}
                      />
                    </div>
                    <div className="flex justify-between items-center text-[11px] text-[#555861]">
                      <span>Exigencia de asistencia mínima: <strong>{classroomData.course.minWatchPercentage}%</strong> por video</span>
                      <span className="font-semibold text-[#2B2D33]">
                        {isCourseCompleted
                          ? '¡100% de lecciones completadas!'
                          : `${classroomData.overallProgress.totalLessons - classroomData.overallProgress.completedLessons} lecciones pendientes`}
                      </span>
                    </div>
                  </div>

                  {/* Insignia destacada y Confeti: Curso Completado */}
                  {isCourseCompleted && (
                    <div className="relative overflow-hidden bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-100 border border-emerald-300 rounded-3xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4 text-emerald-950 shadow-md animate-fade-in">
                      {/* Confeti CSS puro */}
                      <ConfettiCelebration />

                      <div className="flex items-center gap-4 relative z-10">
                        <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md shrink-0 animate-bounce">
                          <Award className="w-7 h-7" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 bg-emerald-200/80 px-2 py-0.5 rounded border border-emerald-300">
                              ¡Felicitaciones! 🎉
                            </span>
                            <h4 className="text-base font-black text-emerald-950">Insignia: Curso Completado</h4>
                          </div>
                          <p className="text-xs text-emerald-800 mt-1">
                            ¡Excelente trabajo! Has completado con éxito todas las lecciones y requisitos del curso.
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 relative z-10 w-full sm:w-auto justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCertificateEnrollmentId(classroomData.enrollment.id);
                            setIsCertificateModalOpen(true);
                          }}
                          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white text-xs font-black shadow-lg shadow-amber-500/30 transition transform hover:-translate-y-0.5 cursor-pointer"
                        >
                          <Award className="w-4 h-4 text-white" />
                          <span>Obtener Mi Certificado</span>
                        </button>
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-black shadow-xs shrink-0 animate-pop">
                          <CheckCircle2 className="w-4 h-4" />
                          Aprobado
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Selector de Pestaña del Aula: Contenido vs Mis Calificaciones */}
            <div className="flex items-center gap-2 bg-white p-1.5 rounded-2xl border border-[#D1D5DB] w-full sm:w-fit shadow-xs">
              <button
                onClick={() => setClassroomViewMode('content')}
                className={`flex-1 sm:flex-initial min-h-[44px] flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  classroomViewMode === 'content'
                    ? 'bg-[#F2412C] text-white shadow-xs'
                    : 'text-[#555861] hover:text-[#2B2D33]'
                }`}
              >
                <Layers className="w-4 h-4" />
                <span>Temario y Contenido</span>
              </button>
              <button
                onClick={() => setClassroomViewMode('grades')}
                className={`flex-1 sm:flex-initial min-h-[44px] flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  classroomViewMode === 'grades'
                    ? 'bg-[#F2412C] text-white shadow-xs'
                    : 'text-[#555861] hover:text-[#2B2D33]'
                }`}
              >
                <Award className="w-4 h-4" />
                <span>Mis Calificaciones</span>
              </button>
            </div>

            {/* VISTA 1: BOLETÍN DE CALIFICACIONES DEL ESTUDIANTE */}
            {classroomViewMode === 'grades' && (
              <StudentGradesView
                courseSlug={classroomData.course.slug}
                onOpenCertificate={(enrollmentId) => {
                  setSelectedCertificateEnrollmentId(enrollmentId);
                  setIsCertificateModalOpen(true);
                }}
                showToast={showToast}
              />
            )}

            {/* VISTA 2: REPRODUCTOR ARRIBA / PRINCIPAL Y BARRA LATERAL CON TEMARIO */}
            {classroomViewMode === 'content' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* 1. Área del Reproductor y Contenido Central (Arriba en móvil / 8 cols en desktop) */}
                <div className="lg:col-span-8 order-1 space-y-6 min-w-0">
                  {selectedLesson ? (
                    <div className="bg-white border border-[#D1D5DB] rounded-3xl p-4 sm:p-6 space-y-6 shadow-xs">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <span className="text-xs text-[#F2412C] font-bold">Lección Actual</span>
                          <h2 className="text-xl font-black text-[#2B2D33]">{selectedLesson.title}</h2>
                        </div>
                        {selectedLesson.isCompleted ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-xl bg-emerald-100 text-emerald-800 border border-emerald-300 shrink-0 animate-pop">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 animate-pop" /> Lección Completada
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-xl bg-[#F8F9FA] text-[#2B2D33] border border-[#D1D5DB] shrink-0">
                            <Clock className="w-3.5 h-3.5 text-[#F2412C]" />
                            Avance: {selectedLesson.currentWatchPercentage}%
                          </span>
                        )}
                      </div>

                      {/* Barra de Progreso de la Lección Actual con animación fluida */}
                      <div className="bg-[#F8F9FA] border border-[#D1D5DB] rounded-2xl p-4 space-y-2">
                        <div className="flex justify-between items-center text-xs">
                          <span className="font-bold text-[#2B2D33]">Progreso de Visualización de esta Lección</span>
                          <span className="font-extrabold text-[#F2412C]">
                            {selectedLesson.isCompleted ? '100%' : `${selectedLesson.currentWatchPercentage}%`}
                          </span>
                        </div>
                        <div className="relative w-full bg-[#E4E6EA] h-2.5 rounded-full overflow-hidden shadow-inner">
                          <div
                            className={`h-full rounded-full transition-all duration-700 ease-out ${
                              selectedLesson.isCompleted ? 'bg-emerald-500' : 'bg-[#F2412C]'
                            }`}
                            style={{
                              width: `${Math.max(
                                selectedLesson.isCompleted ? 100 : selectedLesson.currentWatchPercentage,
                                3
                              )}%`,
                            }}
                          />
                        </div>
                        <div className="flex justify-between text-[11px] text-[#555861]">
                          <span>Mínimo requerido para aprobar: <strong>{classroomData.course.minWatchPercentage}%</strong></span>
                          <span>{selectedLesson.isCompleted ? 'Aprobada ✓' : 'En reproducción'}</span>
                        </div>
                      </div>

                      {/* Reproductor de Video de la Lección */}
                      {selectedLesson.video?.providerRef ? (
                        <YouTubeTracker
                          videoId={selectedLesson.video.providerRef}
                          lessonId={selectedLesson.id}
                          minWatchPercentage={classroomData.course.minWatchPercentage}
                          onProgressUpdate={(stats) => {
                            if (stats.isCompleted) {
                              showToast('success', '¡Felicitaciones! Has completado esta lección.');
                              enterClassroom(classroomData.course.slug);
                            }
                          }}
                        />
                      ) : (
                        <div className="aspect-video bg-[#2B2D33] rounded-2xl flex flex-col items-center justify-center text-[#E4E6EA] space-y-2">
                          <FileText className="w-8 h-8 text-white" />
                          <span className="text-xs">Esta lección no incluye video</span>
                        </div>
                      )}

                      {/* Componentes Pedagógicos de la Unidad */}
                      <div className="pt-4 border-t border-[#E4E6EA]">
                        <UnitClassroomView
                          lesson={selectedLesson}
                          courseSlug={classroomData.course.slug}
                          minWatchPercentage={classroomData.course.minWatchPercentage}
                          onRefreshClassroom={() => enterClassroom(classroomData.course.slug)}
                          showToast={showToast}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="bg-white border border-[#D1D5DB] rounded-3xl p-12 text-center text-[#555861] shadow-xs">
                      Selecciona una lección del temario para comenzar a estudiar.
                    </div>
                  )}
                </div>

                {/* 2. Barra lateral de Temario, Progreso de Módulos y Estados Claros (4 cols en desktop / orden 2 en móvil) */}
                <div className="lg:col-span-4 order-2 space-y-3">
                  <div className="bg-white border border-[#D1D5DB] rounded-3xl p-5 space-y-4 shadow-xs">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-[#2B2D33] flex items-center gap-2">
                        <Layers className="w-4 h-4 text-[#F2412C]" /> Temario del Curso
                      </h3>
                      <span className="text-[11px] font-bold text-[#555861]">
                        {classroomData.modules.length} módulos
                      </span>
                    </div>

                    <div className="space-y-3">
                      {classroomData.modules.map((m, mIdx) => {
                        const isExpanded = expandedModules.includes(m.id);
                        const modTotal = m.lessons.length;
                        const modCompleted = m.lessons.filter((l) => l.isCompleted).length;
                        const modPercent = modTotal > 0 ? Math.round((modCompleted / modTotal) * 100) : 0;
                        const isModFinished = modTotal > 0 && modCompleted === modTotal;

                        // Si el módulo está bloqueado, identificar el módulo anterior incompleto
                        let blockingMessage = '';
                        if (m.isLocked) {
                          const priorIncompleteMod = classroomData.modules
                            .slice(0, mIdx)
                            .find((prev) => prev.lessons.some((l) => !l.isCompleted));
                          if (priorIncompleteMod) {
                            const pendingInPrior = priorIncompleteMod.lessons.filter((l) => !l.isCompleted).length;
                            blockingMessage = `Completa las ${pendingInPrior} lección(es) pendiente(s) de "${priorIncompleteMod.title}" para desbloquear este módulo.`;
                          } else {
                            blockingMessage = 'Completa las lecciones del módulo anterior para desbloquear este contenido.';
                          }
                        }

                        return (
                          <div
                            key={m.id}
                            className={`rounded-2xl border transition-all overflow-hidden ${
                              m.isLocked
                                ? 'bg-[#F4F5F7] border-[#D1D5DB]/80'
                                : 'bg-[#F8F9FA] border-[#D1D5DB]'
                            }`}
                          >
                            {/* Cabecera del Módulo con Barra de Progreso */}
                            <button
                              onClick={() => !m.isLocked && toggleModule(m.id)}
                              disabled={m.isLocked}
                              className={`w-full text-left p-3.5 flex flex-col gap-2 transition ${
                                m.isLocked ? 'cursor-not-allowed opacity-85' : 'cursor-pointer hover:bg-slate-100/60'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-3 w-full">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {m.isLocked ? (
                                    <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                                  ) : isModFinished ? (
                                    <CheckCircle2 className="w-4 h-4 text-emerald-600 animate-pop shrink-0" />
                                  ) : (
                                    <div className="w-2.5 h-2.5 rounded-full bg-[#F2412C] shrink-0" />
                                  )}
                                  <span className="text-xs font-bold text-[#2B2D33] line-clamp-1">
                                    {m.title}
                                  </span>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  {!m.isLocked && (
                                    <span className="text-[10px] font-extrabold text-[#555861]">
                                      {modCompleted}/{modTotal} ({modPercent}%)
                                    </span>
                                  )}
                                  {!m.isLocked && (
                                    <ChevronDown
                                      className={`w-4 h-4 text-[#555861] transition-transform ${
                                        isExpanded ? 'rotate-180' : ''
                                      }`}
                                    />
                                  )}
                                </div>
                              </div>

                              {/* Barra de progreso por módulo con animación */}
                              {!m.isLocked && (
                                <div className="w-full bg-[#E4E6EA] h-1.5 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all duration-500 ease-out ${
                                      isModFinished ? 'bg-emerald-500' : 'bg-[#F2412C]'
                                    }`}
                                    style={{ width: `${Math.max(modPercent, 3)}%` }}
                                  />
                                </div>
                              )}
                            </button>

                            {/* Mensaje de qué falta si el módulo está bloqueado */}
                            {m.isLocked && (
                              <div className="px-3.5 pb-3.5 pt-1 text-[11px] leading-relaxed text-amber-900 bg-amber-50/90 border-t border-amber-200/80 flex items-start gap-2">
                                <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" />
                                <span>{blockingMessage}</span>
                              </div>
                            )}

                            {/* Mensaje de felicitación al terminar el módulo */}
                            {isExpanded && !m.isLocked && isModFinished && (
                              <div className="mx-3 my-2 p-2.5 rounded-xl bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200/90 flex items-center gap-2.5 text-xs text-emerald-900 shadow-xs animate-fade-in">
                                <span className="text-base animate-bounce shrink-0">🎉</span>
                                <div className="min-w-0">
                                  <span className="font-extrabold text-emerald-950 block">¡Excelente trabajo!</span>
                                  <span className="text-[11px] text-emerald-800">Has completado todas las lecciones de este módulo.</span>
                                </div>
                              </div>
                            )}

                            {/* Lecciones del Módulo con Estados Claros (Completada, En curso, Bloqueada) */}
                            {isExpanded && !m.isLocked && (
                              <div className="px-3 pb-3 space-y-1.5 border-t border-[#D1D5DB] pt-2">
                                {m.lessons.map((les) => {
                                  const isCurrent = selectedLesson?.id === les.id;
                                  const watchPct = les.currentWatchPercentage || 0;

                                  return (
                                    <button
                                      key={les.id}
                                      onClick={() => !les.isLocked && setSelectedLesson(les)}
                                      disabled={les.isLocked}
                                      className={`w-full text-left p-2.5 rounded-xl text-xs flex flex-col gap-1.5 transition-all duration-300 cursor-pointer ${
                                        isCurrent
                                          ? 'bg-[#F2412C] text-white font-bold shadow-md shadow-[#F2412C]/20 ring-2 ring-[#F2412C]/30'
                                          : les.isCompleted
                                          ? 'bg-emerald-50/80 hover:bg-emerald-100/70 text-[#2B2D33] border border-emerald-200/80'
                                          : les.isLocked
                                          ? 'bg-[#F4F5F7] opacity-60 text-[#9EA3AC] border border-[#E4E6EA] cursor-not-allowed'
                                          : 'bg-white hover:bg-slate-50 text-[#2B2D33] border border-[#D1D5DB]'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between gap-2 w-full">
                                        <div className="flex items-center gap-2 line-clamp-1 min-w-0">
                                          {les.isCompleted ? (
                                            <CheckCircle2
                                              className={`w-4 h-4 shrink-0 text-emerald-600 animate-pop ${
                                                isCurrent ? 'text-white' : 'text-emerald-600'
                                              }`}
                                            />
                                          ) : les.isLocked ? (
                                            <Lock className="w-3.5 h-3.5 text-[#9EA3AC] shrink-0" />
                                          ) : (
                                            <Play
                                              className={`w-3.5 h-3.5 shrink-0 ${
                                                isCurrent ? 'text-white animate-pulse' : 'text-[#F2412C]'
                                              }`}
                                            />
                                          )}
                                          <span className={`truncate ${les.isLocked ? 'text-[#9EA3AC]' : ''}`}>
                                            {les.title}
                                          </span>
                                        </div>

                                        {/* Estados Claros con Badges: Completada, En curso, Bloqueada */}
                                        <div className="shrink-0 flex items-center">
                                          {les.isCompleted ? (
                                            <span
                                              className={`text-[10px] font-black px-2 py-0.5 rounded-full transition-all ${
                                                isCurrent
                                                  ? 'bg-white/20 text-white'
                                                  : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                              }`}
                                            >
                                              Completada ✓
                                            </span>
                                          ) : les.isLocked ? (
                                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200">
                                              Bloqueada
                                            </span>
                                          ) : isCurrent ? (
                                            <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-white/25 text-white">
                                              En curso ({watchPct}%)
                                            </span>
                                          ) : watchPct > 0 ? (
                                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                                              {watchPct}% visto
                                            </span>
                                          ) : (
                                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-[#555861]">
                                              Por iniciar
                                            </span>
                                          )}
                                        </div>
                                      </div>

                                      {/* Barra de progreso por lección con animación fluida */}
                                      {!les.isCompleted && !les.isLocked && watchPct > 0 && (
                                        <div className="w-full bg-[#E4E6EA] h-1.5 rounded-full overflow-hidden">
                                          <div
                                            className={`h-full rounded-full transition-all duration-500 ease-out ${
                                              isCurrent ? 'bg-white' : 'bg-[#F2412C]'
                                            }`}
                                            style={{ width: `${watchPct}%` }}
                                          />
                                        </div>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* VISTA 5: PANEL ADMINISTRATIVO */}
        {activeTab === 'admin' && currentUser && ['admin', 'superadmin'].includes(currentUser.role) && (
          <div className="animate-fade-in">
            <AdminPanel initialTab={adminSubTab} />
          </div>
        )}
            </main>

            <footer className="px-4 sm:px-8 py-4 border-t border-[#D1D5DB]/70 bg-white/60 text-[11px] text-[#555861] flex flex-col sm:flex-row items-center justify-between gap-2 max-w-7xl w-full mx-auto">
              <span>© {new Date().getFullYear()} EducaSuite 360</span>
              <div className="flex flex-wrap items-center gap-4">
                <a
                  href="/terminos"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToLegalPage('terminos');
                  }}
                  className="hover:text-[#F2412C] underline transition"
                >
                  Términos y condiciones
                </a>
                <a
                  href="/privacidad"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToLegalPage('privacidad');
                  }}
                  className="hover:text-[#F2412C] underline transition"
                >
                  Política de privacidad
                </a>
                <a
                  href="/reembolsos"
                  onClick={(e) => {
                    e.preventDefault();
                    navigateToLegalPage('reembolsos');
                  }}
                  className="hover:text-[#F2412C] underline transition"
                >
                  Política de reembolsos
                </a>
              </div>
            </footer>
          </div>
        </>
      )}

      {/* MODAL DE AUTENTICACIÓN (LOGIN Y REGISTRO CON ACCESO RÁPIDO PARA DEMO) */}
      {authModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4">
          <div className="bg-[#2B2D33] border-0 sm:border border-[#363940] rounded-none sm:rounded-3xl max-w-md w-full min-h-dvh sm:min-h-0 max-h-dvh sm:max-h-[92vh] overflow-y-auto p-6 sm:p-8 shadow-2xl relative space-y-6 flex flex-col justify-center">
            <button
              onClick={() => setAuthModalOpen(false)}
              className="absolute top-4 right-4 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#9EA3AC] hover:text-white hover:bg-[#363940] transition cursor-pointer"
              aria-label="Cerrar"
            >
              ✕
            </button>

            <div className="text-center space-y-1">
              <h3 className="text-2xl font-black text-white">
                {authMode === 'login' ? 'Iniciar Sesión' : 'Crear Cuenta'}
              </h3>
              <p className="text-xs text-[#555861]">
                {authMode === 'login'
                  ? 'Ingresa a tu cuenta para acceder a tus cursos'
                  : 'Regístrate para acceder al catálogo completo'}
              </p>
            </div>

            {/* Accesos Rápidos de Demo — solo en desarrollo */}
            {import.meta.env.DEV && (
              <div className="bg-[#1A1C20] p-4 rounded-2xl border border-[#363940] space-y-2">
                <span className="text-[10px] font-extrabold uppercase text-[#555861] tracking-wider flex items-center gap-1">
                  <UserCheck className="w-3 h-3 text-[#F2412C]" /> Cuentas de Demostración
                </span>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => handleQuickLogin('estudiante@demo.com', 'Estudiante2024!')}
                    className="bg-[#2B2D33] hover:bg-[#363940] text-slate-200 p-2 rounded-xl border border-[#363940] text-left transition"
                  >
                    <strong className="block text-[#F2412C]">Estudiante</strong>
                    <span className="text-[10px] text-[#555861] truncate block">estudiante@demo.com</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickLogin('docente@demo.com', 'Docente2024!')}
                    className="bg-[#2B2D33] hover:bg-[#363940] text-slate-200 p-2 rounded-xl border border-[#363940] text-left transition"
                  >
                    <strong className="block text-blue-400">Docente</strong>
                    <span className="text-[10px] text-[#555861] truncate block">docente@demo.com</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleQuickLogin('admin@demo.com', 'Admin2024!')}
                    className="bg-[#2B2D33] hover:bg-[#363940] text-slate-200 p-2 rounded-xl border border-[#363940] text-left transition"
                  >
                    <strong className="block text-purple-400">Admin</strong>
                    <span className="text-[10px] text-[#555861] truncate block">admin@demo.com</span>
                  </button>
                </div>
              </div>
            )}

            {authMsg && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold ${
                  authMsg.type === 'error'
                    ? 'bg-rose-950/80 text-rose-300 border border-rose-500/30'
                    : 'bg-emerald-950/80 text-emerald-300 border border-emerald-500/30'
                }`}
              >
                {authMsg.text}
              </div>
            )}

            <form onSubmit={authMode === 'login' ? handleLogin : handleRegister} className="space-y-4">
              {authMode === 'register' && (
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#555861]">Nombre Completo</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ej. Juan Pérez"
                    className="w-full bg-[#1A1C20] border border-[#363940] rounded-xl px-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#F2412C]"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#555861]">Correo Electrónico</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="usuario@ejemplo.com"
                  className="w-full bg-[#1A1C20] border border-[#363940] rounded-xl px-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#F2412C]"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[#555861]">Contraseña</label>
                  {authMode === 'login' && (
                    <button
                      type="button"
                      onClick={() => navigateToAuthRecovery('forgot')}
                      className="text-[11px] font-bold text-[#F2412C] hover:underline cursor-pointer"
                    >
                      ¿Olvidaste tu clave?
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full bg-[#1A1C20] border border-[#363940] rounded-xl px-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#F2412C]"
                />
              </div>

              {authMode === 'register' && (
                <label className="flex items-start gap-2.5 text-xs text-[#9EA3AC] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={acceptedLegal}
                    onChange={(e) => setAcceptedLegal(e.target.checked)}
                    className="mt-0.5 rounded border-[#363940] bg-[#1A1C20] text-[#F2412C]"
                  />
                  <span>
                    Acepto los{' '}
                    <a
                      href="/terminos"
                      target="_blank"
                      rel="noreferrer"
                      className="font-bold text-[#F2412C] hover:underline"
                    >
                      términos y condiciones
                    </a>{' '}
                    y la{' '}
                    <a
                      href="/privacidad"
                      target="_blank"
                      rel="noreferrer"
                      className="font-bold text-[#F2412C] hover:underline"
                    >
                      política de privacidad
                    </a>
                    .
                  </span>
                </label>
              )}

              <button
                type="submit"
                className="w-full bg-[#F2412C] hover:bg-[#F5543F] text-white font-bold text-xs py-3 rounded-xl transition shadow-lg shadow-[#F2412C]/30 cursor-pointer"
              >
                {authMode === 'login' ? 'Entrar a la Plataforma' : 'Registrarme'}
              </button>
            </form>

            {/* Continuar con Google (Login y Registro) */}
            {pendingGoogleToken ? (
              <div className="p-3.5 rounded-2xl bg-[#1A1C20] border border-amber-500/40 space-y-3 text-xs">
                <p className="font-bold text-amber-300">
                  Primera vez con Google: acepta las políticas para completar tu acceso.
                </p>
                <label className="flex items-start gap-2 text-[#E4E6EA] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pendingGoogleLegalChecked}
                    onChange={(e) => setPendingGoogleLegalChecked(e.target.checked)}
                    className="mt-0.5 rounded border-[#363940] bg-[#1A1C20] text-[#F2412C]"
                  />
                  <span>
                    Acepto los{' '}
                    <a href="/terminos" target="_blank" rel="noreferrer" className="font-bold text-[#F2412C] underline">
                      términos
                    </a>{' '}
                    y la{' '}
                    <a href="/privacidad" target="_blank" rel="noreferrer" className="font-bold text-[#F2412C] underline">
                      política de privacidad
                    </a>
                    .
                  </span>
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={!pendingGoogleLegalChecked}
                    onClick={() => handleGoogleLogin(pendingGoogleToken, true)}
                    className="flex-1 py-2 px-3 rounded-xl bg-[#F2412C] hover:bg-[#F5543F] disabled:opacity-50 text-white font-bold transition cursor-pointer"
                  >
                    Aceptar y continuar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingGoogleToken(null);
                      setPendingGoogleLegalChecked(false);
                    }}
                    className="px-3 py-2 rounded-xl bg-[#2B2D33] border border-[#363940] text-[#9EA3AC] font-bold cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            ) : (
              <GoogleAuthButton onCredential={handleGoogleLogin} />
            )}

            <div className="text-center pt-2 border-t border-[#363940]">
              <button
                type="button"
                onClick={() => {
                  setAuthMode(authMode === 'login' ? 'register' : 'login');
                  setAuthMsg(null);
                }}
                className="text-xs text-[#F2412C] hover:underline"
              >
                {authMode === 'login'
                  ? '¿No tienes cuenta? Regístrate aquí'
                  : '¿Ya tienes cuenta? Inicia sesión aquí'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Vista Previa Gratuita (Sin registro de progreso) */}
      {previewModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4">
          <div className="bg-white border-0 sm:border border-[#D1D5DB] rounded-none sm:rounded-3xl max-w-3xl w-full h-dvh sm:h-auto max-h-dvh sm:max-h-[92vh] p-4 sm:p-6 shadow-2xl flex flex-col justify-between gap-4 overflow-y-auto animate-fade-in">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#E4E6EA]">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800 border border-sky-200 text-[10px] font-black uppercase tracking-wider">
                    Vista previa gratuita
                  </span>
                  <span className="text-[11px] text-[#555861] truncate">{previewModal.courseTitle}</span>
                </div>
                <h3 className="text-base sm:text-lg font-black text-[#2B2D33] mt-1">
                  {previewModal.lessonTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewModal(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#555861] hover:text-[#2B2D33] hover:bg-slate-100 transition cursor-pointer shrink-0"
                aria-label="Cerrar vista previa"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4">
              {previewModal.loading ? (
                <div className="aspect-video w-full rounded-2xl bg-[#2B2D33] flex items-center justify-center text-white text-xs font-bold">
                  Cargando vista previa...
                </div>
              ) : previewModal.error ? (
                <ErrorState
                  title="Vista previa no disponible"
                  message={previewModal.error}
                  onRetry={() => setPreviewModal(null)}
                />
              ) : previewModal.providerRef ? (
                <div className="aspect-video w-full rounded-2xl overflow-hidden bg-black border border-[#D1D5DB] shadow-md">
                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${previewModal.providerRef}?rel=0&modestbranding=1`}
                    title={previewModal.lessonTitle}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="w-full h-full border-0"
                  />
                </div>
              ) : null}

              {previewModal.description && (
                <p className="text-xs text-[#555861] bg-[#F8F9FA] p-3.5 rounded-2xl border border-[#E4E6EA]">
                  {previewModal.description}
                </p>
              )}

              <p className="text-[11px] text-[#555861] flex items-center gap-1.5">
                <PlayCircle className="w-3.5 h-3.5 text-[#F2412C] shrink-0" />
                <span>Esta es una clase de demostración abierta. Inscríbete al curso para desbloquear todas las unidades y registrar tu progreso.</span>
              </p>
            </div>

            <div className="flex justify-end pt-2 border-t border-[#E4E6EA]">
              <button
                type="button"
                onClick={() => setPreviewModal(null)}
                className="min-h-[44px] px-5 py-2 bg-[#2B2D33] hover:bg-[#1E2024] text-white text-xs font-bold rounded-xl transition cursor-pointer"
              >
                Cerrar vista previa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Vista Previa de Comprobante (Estudiante) */}
      {selectedReceiptUrl && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4">
          <div className="bg-white border-0 sm:border border-[#D1D5DB] rounded-none sm:rounded-3xl max-w-2xl w-full h-dvh sm:h-auto max-h-dvh sm:max-h-[92vh] p-4 sm:p-6 shadow-2xl relative flex flex-col justify-between gap-4 animate-fade-in">
            <div className="flex items-center justify-between pb-3 border-b border-[#E4E6EA] shrink-0">
              <div className="flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-[#F2412C]" />
                <h3 className="text-base font-black text-[#2B2D33]">Comprobante de Pago</h3>
              </div>
              <button
                onClick={() => setSelectedReceiptUrl(null)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#555861] hover:text-[#2B2D33] hover:bg-slate-100 transition cursor-pointer"
                aria-label="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-[#F8F9FA] rounded-2xl p-3 sm:p-4 flex-1 flex items-center justify-center overflow-auto border border-[#D1D5DB]">
              {selectedReceiptUrl.startsWith('data:application/pdf') || /\.pdf(\?|$)/i.test(selectedReceiptUrl) ? (
                <iframe
                  src={selectedReceiptUrl}
                  title="Comprobante PDF"
                  className="w-full h-full min-h-[55vh] rounded-xl border border-[#D1D5DB] bg-white"
                />
              ) : (
                <img
                  src={selectedReceiptUrl}
                  alt="Comprobante"
                  className="max-h-full max-w-full rounded-xl object-contain shadow-sm"
                />
              )}
            </div>
            <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2 shrink-0">
              <button
                onClick={() => setSelectedReceiptUrl(null)}
                className="min-h-[44px] px-4 py-2 bg-[#2B2D33] hover:bg-[#1E2024] text-white text-xs font-bold rounded-xl transition cursor-pointer"
              >
                Cerrar
              </button>
              <a
                href={selectedReceiptUrl}
                download="documento"
                className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#F2412C] hover:bg-[#d93824] text-white text-xs font-bold rounded-xl transition"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>Descargar</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Recibo Interno Imprimible / PDF (Estudiante) */}
      <SaleReceiptModal
        isOpen={selectedSaleReceiptOrderId !== null}
        orderId={selectedSaleReceiptOrderId}
        onClose={() => setSelectedSaleReceiptOrderId(null)}
      />

      {/* Modal de Certificado Oficial (Estudiante) */}
      <CertificateModal
        isOpen={isCertificateModalOpen}
        onClose={() => {
          setIsCertificateModalOpen(false);
          setSelectedCertificateEnrollmentId(null);
          setSelectedInitialCertificate(null);
        }}
        enrollmentId={selectedCertificateEnrollmentId}
        initialCertificate={selectedInitialCertificate}
        onOpenVerify={(certCode) => {
          setVerifyCertificateCode(certCode);
          setIsVerifyModalOpen(true);
        }}
      />

      {/* Modal de Verificación Pública de Certificados */}
      <VerifyCertificateModal
        isOpen={isVerifyModalOpen}
        onClose={() => {
          setIsVerifyModalOpen(false);
          setVerifyCertificateCode(null);
        }}
        initialCode={verifyCertificateCode}
        onViewCourse={(slug) => {
          loadCourseDetail(slug);
        }}
      />

      {/* Recorrido Guiado por Rol (Estudiante / Docente / Admin) */}
      {currentUser && (
        <GuidedTour
          isOpen={isTourOpen}
          role={currentUser.role}
          onComplete={() => {
            markTourSeen(currentUser.id, currentUser.role);
            setIsTourOpen(false);
            showToast('success', '¡Recorrido completado! Puedes repetirlo cuando quieras desde Mi Perfil.');
          }}
          onSkip={() => {
            markTourSeen(currentUser.id, currentUser.role);
            setIsTourOpen(false);
          }}
        />
      )}
    </div>
  );
}
