
import {
  useRouter,
  usePathname,
} from 'expo-router';

import {
  ROUTES,
  MAIN_TAB_ROUTES,

  orderRoute,
  qualityRoute,
  inspectionsRoute,
  tasksRoute,

  type MainTab,
  type TaskFilter,
} from './routes';

// ==========================================
// CONTROLADOR DE NAVEGACIÓN TEXTILFLOW
// ==========================================

export function useOperatorNavigation() {

  const router = useRouter();

  const pathname = usePathname();

  // ========================================
  // NAVEGACIÓN ENTRE PESTAÑAS PRINCIPALES
  // ========================================

  function navigateTab(tab: MainTab) {

    const destination = MAIN_TAB_ROUTES[tab];

    if (pathname === `/${tab}`) {

      return;

    }

    router.replace(destination);

  }

  // ========================================
  // INICIO
  // ========================================

  function goHome() {

    navigateTab('home');

  }

  // ========================================
  // MIS TAREAS
  // ========================================

  function goTasks(
    filter: TaskFilter = 'all'
  ) {

    router.navigate(
      tasksRoute(filter)
    );

  }

  // ========================================
  // ESCÁNER QR
  // ========================================

  function goQR() {

    navigateTab('qr');

  }

  // ========================================
  // PERFIL DEL OPERADOR
  // ========================================

  function goProfile() {

    if (pathname === '/profile') {

      return;

    }

    router.navigate(ROUTES.profile);

  }

  // ========================================
  // NOTIFICACIONES
  // ========================================

  function goNotifications() {

    if (pathname === '/notifications') {

      return;

    }

    router.navigate(
      ROUTES.notifications
    );

  }

  // ========================================
  // DETALLE DEL PEDIDO
  // ========================================

  function goOrder(id: string) {

    router.navigate(
      orderRoute(id)
    );

  }

  // ========================================
  // CONTROL DE CALIDAD
  // ========================================

  function goQuality(id: string) {

    router.navigate(
      qualityRoute(id)
    );

  }

  // ========================================
  // HISTORIAL DE INSPECCIONES
  // ========================================

  function goInspections(id: string) {

    router.navigate(
      inspectionsRoute(id)
    );

  }

  // ========================================
  // REGRESAR A LA PANTALLA ANTERIOR
  // ========================================

  function goBack() {

    if (router.canGoBack()) {

      router.back();

      return;

    }

    if (pathname !== '/home') {

      router.replace(ROUTES.home);

    }

  }

  // ========================================
  // REGRESAR AL DETALLE DEL PEDIDO
  // ========================================

  function goBackToOrder(id: string) {

    router.dismissTo(
      orderRoute(id)
    );

  }

  // ========================================
  // REGRESAR A MIS TAREAS
  // ========================================

  function goBackToTasks() {

    router.dismissTo(
      ROUTES.tasks
    );

  }

  // ========================================
  // REGRESAR AL INICIO
  // ========================================

  function goBackToHome() {

    router.dismissTo(
      ROUTES.home
    );

  }

  // ========================================
  // INICIO DE SESIÓN
  // ========================================

  function goLogin() {

    router.replace(
      ROUTES.login
    );

  }

  // ========================================
  // EXPORTAR FUNCIONES
  // ========================================

  return {

    pathname,

    navigateTab,

    goHome,
    goTasks,
    goQR,

    goProfile,
    goNotifications,

    goOrder,
    goQuality,
    goInspections,

    goBack,
    goBackToOrder,
    goBackToTasks,
    goBackToHome,

    goLogin,

  };

}
