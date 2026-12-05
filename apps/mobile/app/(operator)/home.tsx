import { getTaskStatistics } from '../../src/services/task-statistics.service';
import { isApiMode } from '../../src/config/api.config';







import ResponsiveGrid from '../../src/components/ui/ResponsiveGrid';

import { ROUTES as TEXTILFLOW_ROUTES } from '../../src/navigation/routes';

import { getInitials } from '../../src/utils/getInitials';

import { useState } from 'react';

import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  Modal,
  ActivityIndicator,
} from 'react-native';

import { useRouter } from 'expo-router';

import { SafeAreaView } from
  'react-native-safe-area-context';

import {
  Clock,
  ArrowRight,
  ScanQrCode,
  ShieldCheck,
  Plus,
  X,
  LogOut,
  Bell,
  RefreshCw,
  AlertCircle,
} from 'lucide-react-native';

import { useAuth } from
  '../../src/context/AuthContext';

import { useTasks } from
  '../../src/context/TaskContext';

import { useNotifications } from
  '../../src/context/NotificationContext';

import { formatNotificationDate } from
  '../../src/services/notification.service';

import OperatorHeader from
  '../../src/components/operator/OperatorHeader';

import OperatorNav, {
  type OperatorTab,
} from '../../src/components/operator/OperatorNav';

import StatCard from
  '../../src/components/operator/StatCard';

import TaskCard from
  '../../src/components/operator/TaskCard';

import {
  OPERATOR_COLORS as C,
  OPERATOR_FONTS as F,
} from '../../src/constants/operatorTheme';

import type {
  Task,
  TaskStatus,
} from '../../src/types/task';

// ==========================================
// PANTALLA PRINCIPAL
// ==========================================

export default function HomeScreen() {

  const router = useRouter();

  // ========================================
  // AUTENTICACIÓN
  // ========================================

  const {
    operator,
    logout,
  } = useAuth();

  // ========================================
  // CONTEXTO DE TAREAS
  // ========================================

  const {
    tasks,
    isLoading: tasksLoading,
    error: tasksError,
    reload: reloadTasks,
  } = useTasks();

  // ========================================
  // CONTEXTO DE NOTIFICACIONES
  // ========================================

  const {
    notifications,
    unreadCount,
    isLoading: notificationsLoading,
    error: notificationsError,
  } = useNotifications();

  // ========================================
  // ESTADOS LOCALES
  // ========================================

  const [profileVisible, setProfileVisible] =
    useState(false);

  const [logoutError, setLogoutError] =
    useState('');

  const [loggingOut, setLoggingOut] =
    useState(false);

  // ========================================
  // TAREAS ASIGNADAS
  // ========================================

  const assignedTasks = tasks.filter(
    (task) => task.operatorId === operator?.id
  );

  const {
    pending,
    production,
    review,
    completed,
  } = getTaskStatistics(assignedTasks);

  const remaining =
    assignedTasks.length - completed;

  // ========================================
  // ÚLTIMAS NOTIFICACIONES
  // ========================================

  const recentNotifications = notifications
    .filter(
      (notification) =>
        notification.operatorId === operator?.id
    )
    .slice(0, 2);

  // ========================================
  // FECHA ACTUAL
  // ========================================

  const date = new Date().toLocaleDateString(
    'es-BO',
    {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }
  );

  // ========================================
  // NAVEGACIÓN
  // ========================================

  function openTasks(
    status: TaskStatus | 'all' = 'all'
  ) {

    setProfileVisible(false);

    router.push({
      pathname: TEXTILFLOW_ROUTES.tasks,
      params: {
        filter: status,
      },
    });
  }

  function openTask(task: Task) {

    if (task.operatorId !== operator?.id) {
      return;
    }

    router.push({
      pathname: TEXTILFLOW_ROUTES.orderDetail,
      params: {
        id: task.id,
      },
    });
  }

  function openQR() {

    setProfileVisible(false);

    router.push(TEXTILFLOW_ROUTES.qr);
  }

  function openNotifications() {

    setProfileVisible(false);

    router.push(TEXTILFLOW_ROUTES.notifications);
  }

  function handleNavigation(tab: OperatorTab) {

    if (tab === 'home') {
      setProfileVisible(false);
      return;
    }

    if (tab === 'tasks') {
      openTasks();
      return;
    }

    if (tab === 'qr') {
      openQR();
    }
  }

  function openProfile() {

    setLogoutError('');

    setProfileVisible(true);
  }

  // ========================================
  // CERRAR SESIÓN
  // ========================================

  async function handleLogout() {

    if (loggingOut) {
      return;
    }

    setLogoutError('');
    setLoggingOut(true);

    try {

      await logout();

      setProfileVisible(false);

      router.replace(TEXTILFLOW_ROUTES.login);

    } catch {

      setLogoutError(
        'No se pudo cerrar la sesión. Inténtalo nuevamente.'
      );

    } finally {

      setLoggingOut(false);
    }
  }

  // ========================================
  // INTERFAZ PRINCIPAL
  // ========================================

  return (

    <SafeAreaView style={styles.safeArea}>

      <View style={styles.shell}>

        {/* ENCABEZADO */}

        <OperatorHeader
          page="Inicio"
          
        />

        {/* NAVEGACIÓN */}

        <OperatorNav
          active="home"
          onChange={handleNavigation}
        />

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}
        >

          {/* BIENVENIDA */}

          <View style={styles.welcomeSection}>

            <View style={styles.eyebrow}>

              <View style={styles.greenDot} />

              <Text style={styles.eyebrowText}>
                PANEL DEL OPERADOR
              </Text>

            </View>

            <Text style={styles.greeting}>
              ¡Buen día, {operator?.fullName || 'Operador'}!
            </Text>

            <Text style={styles.description}>
              Cada detalle cuenta. Hagamos que la
              producción fluya.
            </Text>

            <View style={styles.dateRow}>

              <Clock
                size={18}
                color={C.secondary}
                strokeWidth={1.7}
              />

              <Text style={styles.dateText}>
                {date}
              </Text>

            </View>

          </View>

          {isApiMode && (
    <View style={{
      backgroundColor: '#D8E8CE',
      borderRadius: 16,
      padding: 15,
      gap: 5,
    }}>
      <Text style={{
        color: C.primary,
        fontFamily: F.bold,
        fontSize: 14,
      }}>
        Conectado a TextilFlow
      </Text>

      <Text style={styles.description}>
        Versión de pruebas · Solo consulta
      </Text>

      <Pressable
        disabled={tasksLoading}
        onPress={() => void reloadTasks()}
      >
        <Text style={{
          color: C.primary,
          fontFamily: F.bold,
          paddingVertical: 8,
        }}>
          Actualizar información
        </Text>
      </Pressable>
    </View>
  )}

  {/* TARJETA PRINCIPAL */}

          <View style={styles.hero}>

            <View style={styles.heroBadge}>

              <View style={styles.heroDot} />

              <Text style={styles.heroBadgeText}>
                TU JORNADA, EN UN SOLO LUGAR
              </Text>

            </View>

            <Text style={styles.heroTitle}>
              Transformamos ideas en prendas.
            </Text>

            <Text style={styles.heroDescription}>

              {tasksLoading
                ? 'Estamos preparando tus tareas.'
                : tasksError
                  ? 'Consulta tus tareas para reintentar la carga.'
                  : `Tienes ${remaining} tareas por completar. Revisa tus prioridades y da el siguiente paso en la producción.`}

            </Text>

            <Pressable
              style={({ pressed }) => [
                styles.heroButton,
                pressed && styles.pressed,
              ]}
              onPress={() => openTasks()}
              accessibilityRole="button"
            >

              <Text style={styles.heroButtonText}>
                Ver mis tareas
              </Text>

              <ArrowRight
                size={19}
                color={C.primary}
              />

            </Pressable>

          </View>

          {/* ESTADO DE CARGA */}

          {tasksLoading ? (

            <View style={styles.stateCard}>

              <ActivityIndicator
                size="large"
                color={C.primary}
              />

              <Text style={styles.description}>
                Cargando tus tareas...
              </Text>

            </View>

          ) : tasksError ? (

            <View style={styles.errorCard}>

              <AlertCircle
                size={25}
                color="#A64E45"
              />

              <Text style={styles.errorTitle}>
                No se pudieron cargar las tareas
              </Text>

              <Text style={styles.description}>
                {tasksError}
              </Text>

              <Pressable
                style={styles.retryButton}
                onPress={() => {
                  void reloadTasks();
                }}
              >

                <RefreshCw
                  size={17}
                  color={C.primary}
                />

                <Text style={styles.link}>
                  Reintentar
                </Text>

              </Pressable>

            </View>

          ) : (

            <>

              {/* ESTADÍSTICAS */}

              <View style={styles.stats}>

                <ResponsiveGrid>

<StatCard
                    title="Tareas pendientes"
                    count={pending}
                    status="pending"
                    onPress={() =>
                      openTasks('pending')
                    }
                  />

<StatCard
                    title="En producción"
                    count={production}
                    status="production"
                    onPress={() =>
                      openTasks('production')
                    }
                  />

<StatCard
                    title="Por revisar"
                    count={review}
                    status="review"
                    onPress={() =>
                      openTasks('review')
                    }
                  />

<StatCard
                    title="Finalizadas"
                    count={completed}
                    status="completed"
                    onPress={() =>
                      openTasks('completed')
                    }
                  />

</ResponsiveGrid>

              </View>

              {/* TAREAS ASIGNADAS */}

              <View style={styles.section}>

                <View style={styles.sectionHeader}>

                  <Text style={styles.sectionTitle}>
                    Mis tareas
                  </Text>

                  <Pressable
                    onPress={() => openTasks()}
                  >

                    <Text style={styles.link}>
                      Ver todas →
                    </Text>

                  </Pressable>

                </View>

                <Text style={styles.description}>
                  Tus pedidos asignados para hoy.
                </Text>

                <View style={styles.taskList}>

                  {assignedTasks.length === 0 ? (

                    <View style={styles.stateCard}>

                      <Text style={styles.description}>
                        No tienes tareas asignadas.
                      </Text>

                    </View>

                  ) : (

                    assignedTasks.map((task) => (

                      <TaskCard
                        key={task.id}
                        task={task}
                        onPress={() =>
                          openTask(task)
                        }
                      />

                    ))

                  )}

                </View>

              </View>

            </>

          )}

          {/* ESCÁNER QR */}

          <View style={styles.qrCard}>

            <View style={styles.qrIcon}>

              <ScanQrCode
                size={23}
                color={C.primary}
              />

            </View>

            <Text style={styles.sectionTitle}>
              Un escaneo, todo el pedido.
            </Text>

            <Text style={styles.description}>
              Localiza un pedido y consulta su
              detalle de producción al instante.
            </Text>

            <Pressable
              style={({ pressed }) => [
                styles.qrButton,
                pressed && styles.pressed,
              ]}
              onPress={openQR}
            >

              <ScanQrCode
                size={19}
                color={C.primary}
              />

              <Text style={styles.qrButtonText}>
                Escanear código QR
              </Text>

            </Pressable>

            <Text style={styles.qrCaption}>
              Solo pedidos asignados a ti
            </Text>

          </View>

          {/* ÚLTIMOS AVISOS DINÁMICOS */}

          <View style={styles.noticeCard}>

            <View style={styles.sectionHeader}>

              <Text style={styles.sectionTitle}>
                Últimos avisos
              </Text>

              {!notificationsLoading &&
                unreadCount > 0 && (

                  <View style={styles.unreadBadge}>

                    <View style={styles.greenDot} />

                    <Text style={styles.unreadBadgeText}>
                      {unreadCount} sin leer
                    </Text>

                  </View>

              )}

            </View>

            {/* CARGANDO NOTIFICACIONES */}

            {notificationsLoading ? (

              <View style={styles.noticeLoading}>

                <ActivityIndicator
                  size="small"
                  color={C.primary}
                />

                <Text style={styles.description}>
                  Cargando avisos...
                </Text>

              </View>

            ) : notificationsError ? (

              <View style={styles.noticeError}>

                <AlertCircle
                  size={20}
                  color="#A64E45"
                />

                <Text style={styles.noticeErrorText}>
                  No se pudieron cargar los avisos.
                  Abre las notificaciones para reintentar.
                </Text>

              </View>

            ) : recentNotifications.length === 0 ? (

              <View style={styles.emptyNotice}>

                <Bell
                  size={25}
                  color={C.secondary}
                />

                <Text style={styles.description}>
                  No tienes avisos disponibles.
                </Text>

              </View>

            ) : (

              recentNotifications.map(
                (notification) => {

                  const isQuality =
                    notification.type === 'quality_approved' ||
                    notification.type === 'quality_rejected' ||
                    notification.type === 'task_review';

                  const isRejected =
                    notification.type === 'quality_rejected';

                  const NoticeIcon = isRejected
                    ? AlertCircle
                    : isQuality
                      ? ShieldCheck
                      : Plus;

                  return (

                    <Pressable
                      key={notification.id}
                      style={({ pressed }) => [
                        styles.notice,
                        pressed && styles.pressed,
                      ]}
                      onPress={openNotifications}
                      accessibilityRole="button"
                      accessibilityLabel={
                        notification.title
                      }
                    >

                      <View
                        style={[
                          styles.noticeIcon,
                          isRejected &&
                            styles.rejectedNoticeIcon,
                          isQuality &&
                            !isRejected &&
                            styles.qualityNoticeIcon,
                        ]}
                      >

                        <NoticeIcon
                          size={20}
                          color={
                            isRejected
                              ? '#A64E45'
                              : C.primary
                          }
                        />

                      </View>

                      <View style={styles.noticeContent}>

                        <Text style={styles.noticeTitle}>
                          {notification.title}
                        </Text>

                        <Text style={styles.noticeText}>
                          {notification.message}
                        </Text>

                        <Text style={styles.noticeTime}>

                          {formatNotificationDate(
                            notification.createdAt
                          )}

                        </Text>

                      </View>

                      {!notification.isRead && (

                        <View style={styles.greenDot} />

                      )}

                    </Pressable>

                  );
                }
              )

            )}

            {/* VER TODOS LOS AVISOS */}

            <Pressable
              style={styles.noticeLink}
              onPress={openNotifications}
              accessibilityRole="button"
            >

              <Text style={styles.link}>
                Ver todos los avisos
              </Text>

              <ArrowRight
                size={17}
                color={C.primary}
              />

            </Pressable>

          </View>

          {/* PIE DE PANTALLA */}

          <View style={styles.footer}>

            <Text style={styles.footerText}>
              Textilflow · Hecho para que todo fluya.
            </Text>

            <Text style={styles.footerText}>
              MVP de producción · Demo local v0.1
            </Text>

          </View>

        </ScrollView>

      </View>

      {/* MODAL DE PERFIL */}

      <Modal
        visible={profileVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {

          if (!loggingOut) {
            setProfileVisible(false);
          }

        }}
      >

        <View style={styles.overlay}>

          <View style={styles.modal}>

            <View style={styles.sectionHeader}>

              <Text style={styles.sectionTitle}>
                Mi perfil
              </Text>

              <Pressable
                disabled={loggingOut}
                onPress={() =>
                  setProfileVisible(false)
                }
                accessibilityLabel="Cerrar perfil"
              >

                <X
                  size={24}
                  color={C.primary}
                />

              </Pressable>

            </View>

            <View style={styles.profileAvatar}>

              <Text style={styles.profileInitials}>
                {getInitials(operator?.fullName ?? '')}
              </Text>

            </View>

            <Text style={styles.profileName}>
              {operator?.fullName || 'Operador'}
            </Text>

            <Text style={styles.profileEmail}>
              {operator?.email}
            </Text>

            <View style={styles.profileRole}>

              <ShieldCheck
                size={17}
                color={C.primary}
              />

              <Text style={styles.profileRoleText}>
                Operador de producción
              </Text>

            </View>

            {logoutError !== '' && (

              <Text style={styles.errorText}>
                {logoutError}
              </Text>

            )}

            <Pressable
              disabled={loggingOut}
              style={[
                styles.logoutButton,
                loggingOut && styles.disabled,
              ]}
              onPress={() => {
                void handleLogout();
              }}
            >

              {loggingOut ? (

                <ActivityIndicator
                  size="small"
                  color="#FFFFFF"
                />

              ) : (

                <LogOut
                  size={19}
                  color="#FFFFFF"
                />

              )}

              <Text style={styles.logoutText}>

                {loggingOut
                  ? 'Cerrando sesión...'
                  : 'Cerrar sesión'}

              </Text>

            </Pressable>

          </View>

        </View>

      </Modal>

    </SafeAreaView>

  );
}

// ==========================================
// ESTILOS
// ==========================================

const styles = StyleSheet.create({

  safeArea: {
    flex: 1,
    backgroundColor: C.background,
  },

  shell: {
    flex: 1,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: C.background,
  },

  content: {
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: 30,
    gap: 22,
  },

  welcomeSection: {
    gap: 10,
  },

  eyebrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },

  greenDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: C.accent,
  },

  eyebrowText: {
    color: C.secondary,
    fontFamily: F.bold,
    fontSize: 10,
    letterSpacing: 1.2,
  },

  greeting: {
    color: C.primary,
    fontFamily: F.extraBold,
    fontSize: 29,
    lineHeight: 37,
  },

  description: {
    color: C.secondary,
    fontFamily: F.medium,
    fontSize: 13,
    lineHeight: 21,
  },

  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 4,
  },

  dateText: {
    color: C.secondary,
    fontFamily: F.medium,
    fontSize: 12,
    textTransform: 'capitalize',
  },

  hero: {
    backgroundColor: C.primary,
    borderRadius: 25,
    padding: 24,
    gap: 17,
  },

  heroBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF15',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 20,
    gap: 7,
  },

  heroDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#D8E8CE',
  },

  heroBadgeText: {
    color: '#D8E8CE',
    fontFamily: F.bold,
    fontSize: 9,
    letterSpacing: 0.6,
  },

  heroTitle: {
    color: '#FFFFFF',
    fontFamily: F.extraBold,
    fontSize: 29,
    lineHeight: 37,
  },

  heroDescription: {
    color: '#DDE7E3',
    fontFamily: F.medium,
    fontSize: 13,
    lineHeight: 22,
  },

  heroButton: {
    backgroundColor: '#D8E8CE',
    borderRadius: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 17,
    paddingVertical: 15,
    marginTop: 3,
  },

  heroButtonText: {
    color: C.primary,
    fontFamily: F.bold,
    fontSize: 13,
  },

  stats: {
    gap: 12,
  },

  statsRow: {
    flexDirection: 'row',
    gap: 12,
  },

  section: {
    gap: 12,
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },

  sectionTitle: {
    color: C.primary,
    fontFamily: F.extraBold,
    fontSize: 18,
    lineHeight: 26,
    flexShrink: 1,
  },

  link: {
    color: C.primary,
    fontFamily: F.bold,
    fontSize: 12,
  },

  taskList: {
    gap: 12,
  },

  qrCard: {
    backgroundColor: '#E5F0F3',
    borderRadius: 23,
    padding: 20,
    gap: 13,
    borderWidth: 1,
    borderColor: '#D5E4E8',
  },

  qrIcon: {
    width: 46,
    height: 46,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },

  qrButton: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CADCE0',
    borderRadius: 13,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },

  qrButtonText: {
    color: C.primary,
    fontFamily: F.bold,
    fontSize: 13,
  },

  qrCaption: {
    color: C.secondary,
    fontFamily: F.medium,
    fontSize: 11,
    textAlign: 'center',
  },

  noticeCard: {
    backgroundColor: C.surface,
    borderRadius: 23,
    borderWidth: 1,
    borderColor: C.border,
    padding: 18,
    gap: 16,
  },

  unreadBadge: {
    backgroundColor: '#D8E8CE',
    borderRadius: 20,
    paddingHorizontal: 9,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },

  unreadBadgeText: {
    color: C.primary,
    fontFamily: F.bold,
    fontSize: 10,
  },

  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    paddingBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },

  noticeIcon: {
    width: 42,
    height: 42,
    backgroundColor: '#E5F0F3',
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },

  qualityNoticeIcon: {
    backgroundColor: '#D8E8CE',
  },

  rejectedNoticeIcon: {
    backgroundColor: '#F5E7E2',
  },

  noticeContent: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },

  noticeTitle: {
    color: C.primary,
    fontFamily: F.bold,
    fontSize: 13,
    lineHeight: 19,
  },

  noticeText: {
    color: C.secondary,
    fontFamily: F.medium,
    fontSize: 12,
    lineHeight: 19,
  },

  noticeTime: {
    color: C.secondary,
    fontFamily: F.medium,
    fontSize: 10,
    marginTop: 2,
  },

  noticeLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    minHeight: 38,
  },

  noticeLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 15,
  },

  noticeError: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#F5E7E2',
    padding: 12,
    borderRadius: 12,
    gap: 9,
  },

  noticeErrorText: {
    flex: 1,
    color: '#A64E45',
    fontFamily: F.medium,
    fontSize: 12,
    lineHeight: 19,
  },

  emptyNotice: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
    gap: 10,
  },

  stateCard: {
    backgroundColor: C.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.border,
    padding: 25,
    alignItems: 'center',
    gap: 12,
  },

  errorCard: {
    backgroundColor: '#F5E7E2',
    borderRadius: 18,
    padding: 20,
    gap: 12,
  },

  errorTitle: {
    color: '#A64E45',
    fontFamily: F.bold,
    fontSize: 15,
  },

  retryButton: {
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    padding: 13,
    gap: 8,
  },

  footer: {
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingTop: 22,
    paddingBottom: 10,
    gap: 6,
  },

  footerText: {
    color: C.secondary,
    fontFamily: F.medium,
    fontSize: 10,
    textAlign: 'center',
  },

  overlay: {
    flex: 1,
    backgroundColor: '#102C38AA',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },

  modal: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: C.surface,
    borderRadius: 25,
    padding: 24,
    gap: 17,
  },

  profileAvatar: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: '#DCE6D8',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },

  profileInitials: {
    color: C.primary,
    fontFamily: F.extraBold,
    fontSize: 24,
  },

  profileName: {
    color: C.primary,
    fontFamily: F.extraBold,
    fontSize: 20,
    textAlign: 'center',
  },

  profileEmail: {
    color: C.secondary,
    fontFamily: F.medium,
    fontSize: 13,
    textAlign: 'center',
  },

  profileRole: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#D8E8CE',
    padding: 12,
    borderRadius: 12,
    gap: 8,
  },

  profileRoleText: {
    color: C.primary,
    fontFamily: F.bold,
    fontSize: 12,
  },

  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.primary,
    padding: 16,
    borderRadius: 13,
    marginTop: 5,
    gap: 10,
  },

  logoutText: {
    color: '#FFFFFF',
    fontFamily: F.bold,
    fontSize: 13,
  },

  errorText: {
    color: '#A64E45',
    fontFamily: F.medium,
    fontSize: 12,
    lineHeight: 19,
  },

  pressed: {
    opacity: 0.7,
  },

  disabled: {
    opacity: 0.5,
  },

});
