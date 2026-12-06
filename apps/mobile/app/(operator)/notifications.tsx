import { isApiMode } from '../../src/config/api.config';
import { ROUTES as TEXTILFLOW_ROUTES } from '../../src/navigation/routes';


import { useState } from 'react';

import { useAuth } from '../../src/context/AuthContext';

import TaskCard from
  '../../src/components/operator/TaskCard';

import type { Task } from '../../src/types/task';

import {
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';

import {
  useRouter,
} from 'expo-router';

import {
  SafeAreaView,
} from 'react-native-safe-area-context';

import {
  ArrowLeft,
  Bell,
  BellRing,
  BellOff,
  CheckCheck,
  AlertCircle,
  RefreshCw,
  Clock,
} from 'lucide-react-native';

import {
  useNotifications,
} from '../../src/context/NotificationContext';

import {
  useTasks,
} from '../../src/context/TaskContext';

import NotificationCard from
  '../../src/components/operator/NotificationCard';

import type {
  NotificationFilter,
  OperatorNotification,
} from '../../src/types/notification';

// ==========================================
// COLORES
// ==========================================

const C = {
  primary: '#1D4352',
  background: '#F3F5EF',
  surface: '#FAFBF5',
  secondary: '#65736F',
  accent: '#80A58F',
  green: '#D8E8CE',
  blue: '#E5F0F3',
  border: '#DDE3D9',
  white: '#FFFFFF',
  danger: '#A64E45',
  dangerLight: '#F5E7E2',
  success: '#52775C',
};

// ==========================================
// TIPOGRAFÍA
// ==========================================

const F = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semibold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  extraBold: 'Manrope_800ExtraBold',
};

// ==========================================
// PANTALLA PRINCIPAL
// ==========================================

export default function NotificationsScreen() {

  const router = useRouter();

  const { operator } = useAuth();

  const [selectedOrderId, setSelectedOrderId] =
    useState<string | null>(null);

  const {
    summary,
    unreadCount,
    isLoading,
    isSaving,
    error,
    getNotifications,
    markAsRead,
    markAllAsRead,
    reload,
  } = useNotifications();

  const {
    getTask,
    tasks,
    isLoading: tasksLoading,
    error: tasksError,
    reload: reloadTasks,
  } = useTasks();

  const [filter, setFilter] =
    useState<NotificationFilter>('all');

  const [actionError, setActionError] =
    useState('');

  const [refreshing, setRefreshing] =
    useState(false);

  const [actionBusy, setActionBusy] =
    useState(false);

  const notifications =
    getNotifications(filter);

  const busy =
    isSaving ||
    refreshing ||
    actionBusy ||
    isLoading;

  const filters: {
    value: NotificationFilter;
    label: string;
    count: number;
  }[] = [

    {
      value: 'all',
      label: 'Todas',
      count: summary.total,
    },

    {
      value: 'unread',
      label: 'Sin leer',
      count: summary.unread,
    },

    {
      value: 'read',
      label: 'Leídas',
      count: summary.read,
    },
  ];

  // ========================================
  // REGRESAR
  // ========================================

  function goBack() {

    if (router.canGoBack()) {

      router.back();

    } else {

      router.replace(TEXTILFLOW_ROUTES.home);
    }
  }

  // ========================================
  // ACTUALIZAR NOTIFICACIONES
  // ========================================

  async function handleRefresh() {

    if (busy) {
      return;
    }

    setRefreshing(true);
    setActionError('');

    try {

      await reloadTasks();

      await reload();

    } catch (err) {

      console.error(
        '[NOTIFICATIONS] Refresh:',
        err
      );

      setActionError(
        'No se pudieron actualizar los avisos.'
      );

    } finally {

      setRefreshing(false);
    }
  }

  // ========================================
  // MARCAR UNA COMO LEÍDA
  // ========================================

  async function handleMarkAsRead(
    notificationId: string
  ) {

    if (busy) {
      return;
    }

    setActionBusy(true);
    setActionError('');

    try {

      await markAsRead(notificationId);

    } catch (err) {

      setActionError(

        err instanceof Error

          ? err.message

          : 'No se pudo actualizar la notificación.'
      );

    } finally {

      setActionBusy(false);
    }
  }

  // ========================================
  // MARCAR TODAS COMO LEÍDAS
  // ========================================

  async function handleMarkAllAsRead() {

    if (
      busy ||
      unreadCount === 0
    ) {
      return;
    }

    setActionBusy(true);
    setActionError('');

    try {

      await markAllAsRead();

    } catch (err) {

      setActionError(

        err instanceof Error

          ? err.message

          : 'No se pudieron actualizar las notificaciones.'
      );

    } finally {

      setActionBusy(false);
    }
  }

  // ========================================
  // ABRIR PEDIDO RELACIONADO
  // ========================================


  function getOrderId(task: Task): string | undefined {
    return (
      task as Task & {
        orderId?: string;
        remote?: { orderId?: string };
      }
    ).orderId ?? (
      task as Task & {
        remote?: { orderId?: string };
      }
    ).remote?.orderId;
  }

  function openAuthorizedTask(task: Task) {
    if (
      !operator ||
      tasksLoading ||
      tasksError ||
      task.operatorId !== operator.id ||
      !getTask(task.id)
    ) {
      setActionError(
        'La tarea no está disponible o no está autorizada.'
      );

      return;
    }

    setSelectedOrderId(null);

    router.push({
      pathname: TEXTILFLOW_ROUTES.orderDetail,
      params: {
        id: task.id,
      },
    });
  }

  async function handleOpenTask(
    notification: OperatorNotification
  ) {
    if (busy) {
      return;
    }

    setActionError('');
    setSelectedOrderId(null);

    if (
      !operator ||
      notification.operatorId !== operator.id
    ) {
      setActionError('Notificación no autorizada.');
      return;
    }

    if (tasksLoading || tasksError) {
      setActionError(
        'Actualiza las tareas antes de abrir el pedido.'
      );

      return;
    }

    const matches = tasks.filter(item =>
      item.operatorId === operator.id &&
      (
        notification.taskId
          ? item.id === notification.taskId
          : Boolean(notification.orderId) &&
            getOrderId(item) === notification.orderId
      )
    );

    if (matches.length === 0) {
      setActionError(
        'El pedido relacionado no tiene tareas disponibles para tu cuenta.'
      );

      return;
    }

    setActionBusy(true);

    try {
      if (!notification.isRead) {
        await markAsRead(notification.id);
      }

      if (matches.length === 1) {
        openAuthorizedTask(matches[0]);
        return;
      }

      setSelectedOrderId(
        notification.orderId ?? null
      );

    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : 'No se pudo abrir el pedido.'
      );

    } finally {
      setActionBusy(false);
    }
  }

  // ========================================
  // MENSAJES PARA ESTADOS VACÍOS
  // ========================================

  function getEmptyTitle(): string {

    switch (filter) {

      case 'unread':

        return isApiMode && unreadCount > 0
          ? 'Sin avisos recientes pendientes'
          : 'Estás al día';

      case 'read':

        return 'Sin notificaciones leídas';

      default:

        return 'No tienes notificaciones';
    }
  }

  function getEmptyMessage(): string {

    switch (filter) {

      case 'unread':

        return isApiMode && unreadCount > 0
          ? 'Existen avisos sin leer fuera del listado reciente.'
          : 'Has leído todas tus notificaciones. Las nuevas actualizaciones aparecerán aquí.';

      case 'read':

        return 'Las notificaciones que marques como leídas aparecerán en esta sección.';

      default:

        return 'Cuando tengas novedades relacionadas con tus pedidos, podrás consultarlas aquí.';
    }
  }

  // ========================================
  // INTERFAZ
  // ========================================

  return (

    <SafeAreaView style={styles.safeArea}>

      <View style={styles.container}>

        {/* ENCABEZADO */}

        <View style={styles.header}>

          <Pressable
            onPress={goBack}
            accessibilityRole="button"
            accessibilityLabel="Regresar"
            style={({ pressed }) => [
              styles.backButton,
              pressed && styles.pressed,
            ]}
          >

            <ArrowLeft
              size={23}
              color={C.primary}
            />

          </Pressable>

          <View style={styles.brand}>

            <Text style={styles.brandName}>
              textilflow.
            </Text>

            <Text style={styles.breadcrumb}>
              Mi espacio / Notificaciones
            </Text>

          </View>

          <View style={styles.headerBell}>

            <Bell
              size={23}
              color={C.primary}
            />

            {unreadCount > 0 && (

              <View style={styles.headerBadge}>

                <Text style={styles.badgeText}>

                  {unreadCount > 99
                    ? '99+'
                    : unreadCount}

                </Text>

              </View>
            )}

          </View>

        </View>

        {/* CONTENIDO */}

        <ScrollView

          style={styles.scroll}

          contentContainerStyle={
            styles.scrollContent
          }

          showsVerticalScrollIndicator={false}

          refreshControl={

            <RefreshControl

              refreshing={refreshing}

              onRefresh={() => {
                void handleRefresh();
              }}

              tintColor={C.primary}

              colors={[C.primary]}
            />
          }
        >

          {/* PRESENTACIÓN */}

          <View style={styles.intro}>

            <View style={styles.eyebrowRow}>

              <View style={styles.eyebrowDot} />

              <Text style={styles.eyebrow}>
                CENTRO DE ACTIVIDAD
              </Text>

            </View>

            <Text style={styles.title}>
              Notificaciones
            </Text>

            <Text style={styles.description}>
              Mantente al día con tu actividad
              de producción.
            </Text>

          </View>

          {/* RESUMEN */}

          <View style={styles.hero}>

            <View style={styles.heroTop}>

              <View style={styles.heroContent}>

                <Text style={styles.heroLabel}>
                  Tu actividad
                </Text>

                <Text style={styles.heroTitle}>

                  {String(unreadCount).padStart(
                    2,
                    '0'
                  )} sin leer

                </Text>

                <Text style={styles.heroDescription}>

                  {unreadCount > 0

                    ? 'Revisa las últimas novedades de tus pedidos.'

                    : 'No tienes avisos pendientes de lectura.'}

                </Text>

              </View>

              <View style={styles.heroIcon}>

                <BellRing
                  size={38}
                  color={C.green}
                  strokeWidth={1.6}
                />

              </View>

            </View>

            <View style={styles.heroDivider} />

            <View style={styles.statsRow}>

              <StatItem
                label={isApiMode ? "Recientes" : "Totales"}
                value={summary.total}
              />

              <View style={styles.statDivider} />

              <StatItem
                label={isApiMode ? "Sin leer (lista)" : "Sin leer"}
                value={summary.unread}
              />

              <View style={styles.statDivider} />

              <StatItem
                label={isApiMode ? "Leídas (lista)" : "Leídas"}
                value={summary.read}
              />

            </View>

          </View>

          {/* FILTROS */}

          <View style={styles.filters}>

            {filters.map((item) => {

              const active =
                filter === item.value;

              return (

                <Pressable

                  key={item.value}

                  onPress={() => {
                    setFilter(item.value);
                  }}

                  accessibilityRole="button"

                  accessibilityState={{
                    selected: active,
                  }}

                  style={({ pressed }) => [

                    styles.filterButton,

                    active &&
                      styles.activeFilter,

                    pressed &&
                      styles.pressed,
                  ]}
                >

                  <Text

                    style={[

                      styles.filterText,

                      active &&
                        styles.activeFilterText,
                    ]}
                  >

                    {item.label}

                  </Text>

                  <View

                    style={[

                      styles.filterCount,

                      active &&
                        styles.activeFilterCount,
                    ]}
                  >

                    <Text

                      style={[

                        styles.filterCountText,

                        active &&
                          styles.activeFilterCountText,
                      ]}
                    >

                      {item.count}

                    </Text>

                  </View>

                </Pressable>
              );
            })}

          </View>

          {/* ACTIVIDAD RECIENTE */}

          <View style={styles.sectionHeader}>

            <View style={styles.sectionInfo}>

              <Text style={styles.sectionTitle}>
                Actividad reciente
              </Text>

              <Text style={styles.sectionDescription}>

                {notifications.length}

                {' avisos disponibles'}

              </Text>

            </View>

            <Pressable

              disabled={
                busy ||
                unreadCount === 0
              }

              onPress={() => {
                void handleMarkAllAsRead();
              }}

              accessibilityRole="button"

              accessibilityLabel={
                'Marcar todas las notificaciones como leídas'
              }

              style={({ pressed }) => [

                styles.markAllButton,

                pressed &&
                  styles.pressed,

                (
                  busy ||
                  unreadCount === 0
                ) &&
                  styles.disabled,
              ]}
            >

              <CheckCheck
                size={18}
                color={C.success}
              />

              <Text style={styles.markAllText}>
                Marcar todas
              </Text>

            </Pressable>

          </View>

          {/* ESTADO DE GUARDADO */}

          {isSaving && !isLoading && (

            <View style={styles.savingRow}>

              <ActivityIndicator
                size="small"
                color={C.primary}
              />

              <Text style={styles.savingText}>
                Actualizando notificaciones...
              </Text>

            </View>
          )}

          {/* ERRORES */}

          {(error || actionError) !== '' && (

            <View

              accessibilityLiveRegion="polite"

              style={styles.errorCard}
            >

              <View style={styles.errorContent}>

                <AlertCircle
                  size={24}
                  color={C.danger}
                />

                <Text style={styles.errorText}>

                  {actionError || error}

                </Text>

              </View>

              <Pressable

                disabled={busy}

                onPress={() => {
                  void handleRefresh();
                }}

                style={styles.retryButton}
              >

                <RefreshCw
                  size={16}
                  color={C.danger}
                />

                <Text style={styles.retryText}>
                  Reintentar
                </Text>

              </Pressable>

            </View>
          )}


          {selectedOrderId &&
            operator &&
            !tasksLoading &&
            !tasksError && (

            <View style={{
              backgroundColor: C.surface,
              borderRadius: 18,
              borderWidth: 1,
              borderColor: C.border,
              padding: 16,
              marginBottom: 16,
              gap: 12,
            }}>

              <Text style={{
                fontFamily: F.bold,
                fontSize: 20,
                color: C.primary,
              }}>
                Tareas del pedido
              </Text>

              <Text style={{
                fontFamily: F.regular,
                fontSize: 13,
                color: C.secondary,
              }}>
                Selecciona la tarea que deseas gestionar.
              </Text>

              {tasks
                .filter(item =>
                  item.operatorId === operator.id &&
                  getOrderId(item) === selectedOrderId
                )
                .map(item => (
                  <TaskCard
                    key={item.id}
                    task={item}
                    onPress={() =>
                      openAuthorizedTask(item)
                    }
                  />
                ))}

              <Pressable
                onPress={() =>
                  setSelectedOrderId(null)
                }
                style={{
                  padding: 12,
                  borderRadius: 10,
                  backgroundColor: C.background,
                  alignItems: 'center',
                }}
              >
                <Text style={{
                  color: C.primary,
                  fontFamily: F.bold,
                }}>
                  Cerrar selector
                </Text>
              </Pressable>

            </View>
          )}

          {/* CARGANDO */}


          {isLoading ? (

            <View style={styles.loadingCard}>

              <ActivityIndicator
                size="large"
                color={C.primary}
              />

              <Text style={styles.loadingText}>
                Cargando notificaciones...
              </Text>

            </View>

          ) : notifications.length > 0 ? (

            /* LISTADO */

            <View>

              {notifications.map(
                (notification) => (

                  <NotificationCard

                    key={notification.id}

                    notification={notification}

                    disabled={busy}

                    onPress={(item) => {
                      void handleOpenTask(item);
                    }}

                    onMarkAsRead={(id) => {
                      void handleMarkAsRead(id);
                    }}
                  />
                )
              )}

            </View>

          ) : !(error || actionError) ? (

            /* ESTADO VACÍO */

            <View style={styles.emptyCard}>

              <View style={styles.emptyIcon}>

                {filter === 'unread' ? (

                  <CheckCheck
                    size={37}
                    color={C.success}
                  />

                ) : (

                  <BellOff
                    size={37}
                    color={C.primary}
                  />
                )}

              </View>

              <Text style={styles.emptyTitle}>

                {getEmptyTitle()}

              </Text>

              <Text style={styles.emptyMessage}>

                {getEmptyMessage()}

              </Text>

              {filter !== 'all' && (

                <Pressable

                  onPress={() => {
                    setFilter('all');
                  }}

                  style={({ pressed }) => [

                    styles.emptyButton,

                    pressed &&
                      styles.pressed,
                  ]}
                >

                  <Text style={styles.emptyButtonText}>
                    Ver todas
                  </Text>

                </Pressable>
              )}

            </View>

          ) : null}

          {/* INFORMACIÓN */}

          <View style={styles.infoCard}>

            <Clock
              size={19}
              color={C.primary}
            />

            <Text style={styles.infoText}>
              {isApiMode
                ? 'Consulta tus notificaciones. Los cambios de lectura se guardan en tu cuenta.'
                : 'Los avisos corresponden únicamente a tus pedidos y actividades de producción.'}
            </Text>

          </View>

          {/* FOOTER */}

          <View style={styles.footer}>

            <Text style={styles.footerText}>
              TextilFlow © 2026
            </Text>

            <Text style={styles.footerSubtext}>
              Cada detalle cuenta.
            </Text>

          </View>

        </ScrollView>

      </View>

    </SafeAreaView>
  );
}

// ==========================================
// COMPONENTE DE ESTADÍSTICAS
// ==========================================

function StatItem({

  label,

  value,

}: {

  label: string;

  value: number;

}) {

  return (

    <View style={styles.statItem}>

      <Text style={styles.statValue}>

        {String(value).padStart(2, '0')}

      </Text>

      <Text style={styles.statLabel}>

        {label}

      </Text>

    </View>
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

  container: {
    flex: 1,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },

  backButton: {
    width: 43,
    height: 43,
    borderRadius: 14,
    backgroundColor: C.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: C.border,
  },

  brand: {
    flex: 1,
    minWidth: 0,
  },

  brandName: {
    fontFamily: F.extraBold,
    fontSize: 23,
    color: C.primary,
    letterSpacing: -1,
  },

  breadcrumb: {
    fontFamily: F.medium,
    fontSize: 10,
    color: C.secondary,
    marginTop: 2,
  },

  headerBell: {
    width: 44,
    height: 44,
    borderRadius: 15,
    backgroundColor: C.green,
    alignItems: 'center',
    justifyContent: 'center',
  },

  headerBadge: {
    position: 'absolute',
    top: -4,
    right: -5,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 4,
    borderRadius: 10,
    backgroundColor: C.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: C.background,
  },

  badgeText: {
    fontFamily: F.bold,
    color: C.white,
    fontSize: 9,
  },

  scroll: {
    flex: 1,
  },

  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 24,
    paddingBottom: 30,
  },

  intro: {
    marginBottom: 22,
  },

  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 10,
  },

  eyebrowDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: C.accent,
  },

  eyebrow: {
    fontFamily: F.bold,
    color: C.secondary,
    fontSize: 10,
    letterSpacing: 1.6,
  },

  title: {
    fontFamily: F.extraBold,
    color: C.primary,
    fontSize: 30,
    letterSpacing: -1.2,
  },

  description: {
    fontFamily: F.medium,
    color: C.secondary,
    fontSize: 13,
    lineHeight: 21,
    marginTop: 7,
  },

  hero: {
    backgroundColor: C.primary,
    borderRadius: 25,
    padding: 22,
    marginBottom: 22,
  },

  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },

  heroContent: {
    flex: 1,
  },

  heroLabel: {
    fontFamily: F.semibold,
    fontSize: 12,
    color: C.green,
  },

  heroTitle: {
    fontFamily: F.extraBold,
    color: C.white,
    fontSize: 32,
    letterSpacing: -1,
    marginTop: 5,
  },

  heroDescription: {
    fontFamily: F.medium,
    color: '#D5E3E3',
    fontSize: 11,
    lineHeight: 18,
    marginTop: 7,
  },

  heroIcon: {
    width: 70,
    height: 70,
    borderRadius: 23,
    backgroundColor: '#FFFFFF12',
    alignItems: 'center',
    justifyContent: 'center',
  },

  heroDivider: {
    height: 1,
    backgroundColor: '#FFFFFF25',
    marginVertical: 19,
  },

  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  statItem: {
    flex: 1,
    alignItems: 'center',
  },

  statValue: {
    fontFamily: F.extraBold,
    fontSize: 25,
    color: C.white,
  },

  statLabel: {
    fontFamily: F.medium,
    fontSize: 10,
    color: C.green,
    marginTop: 4,
  },

  statDivider: {
    width: 1,
    height: 35,
    backgroundColor: '#FFFFFF25',
  },

  filters: {
    flexDirection: 'row',
    gap: 7,
    marginBottom: 24,
  },

  filterButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 5,
    paddingVertical: 12,
    paddingHorizontal: 5,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 13,
  },

  activeFilter: {
    backgroundColor: C.primary,
    borderColor: C.primary,
  },

  filterText: {
    fontFamily: F.bold,
    fontSize: 11,
    color: C.secondary,
  },

  activeFilterText: {
    color: C.white,
  },

  filterCount: {
    minWidth: 19,
    height: 19,
    paddingHorizontal: 4,
    borderRadius: 7,
    backgroundColor: C.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },

  activeFilterCount: {
    backgroundColor: '#FFFFFF20',
  },

  filterCountText: {
    fontFamily: F.bold,
    fontSize: 10,
    color: C.primary,
  },

  activeFilterCountText: {
    color: C.white,
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 15,
  },

  sectionInfo: {
    flex: 1,
  },

  sectionTitle: {
    fontFamily: F.extraBold,
    fontSize: 18,
    color: C.primary,
  },

  sectionDescription: {
    fontFamily: F.medium,
    fontSize: 11,
    color: C.secondary,
    marginTop: 4,
  },

  markAllButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: C.green,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 11,
    minHeight: 44,
  },

  markAllText: {
    fontFamily: F.bold,
    color: C.success,
    fontSize: 10,
  },

  savingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 12,
  },

  savingText: {
    fontFamily: F.medium,
    color: C.secondary,
    fontSize: 11,
  },

  loadingCard: {
    backgroundColor: C.surface,
    borderRadius: 22,
    padding: 35,
    alignItems: 'center',
    gap: 15,
  },

  loadingText: {
    fontFamily: F.medium,
    color: C.secondary,
    fontSize: 13,
  },

  errorCard: {
    backgroundColor: C.dangerLight,
    borderRadius: 16,
    padding: 15,
    marginBottom: 16,
  },

  errorContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  errorText: {
    flex: 1,
    fontFamily: F.medium,
    color: C.danger,
    fontSize: 12,
    lineHeight: 19,
  },

  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    gap: 6,
    padding: 10,
    marginTop: 8,
  },

  retryText: {
    fontFamily: F.bold,
    color: C.danger,
    fontSize: 12,
  },

  emptyCard: {
    backgroundColor: C.surface,
    borderRadius: 23,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    padding: 28,
  },

  emptyIcon: {
    width: 80,
    height: 80,
    borderRadius: 26,
    backgroundColor: C.green,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 17,
  },

  emptyTitle: {
    fontFamily: F.extraBold,
    fontSize: 18,
    color: C.primary,
    textAlign: 'center',
  },

  emptyMessage: {
    fontFamily: F.medium,
    fontSize: 12,
    lineHeight: 20,
    color: C.secondary,
    textAlign: 'center',
    marginTop: 9,
  },

  emptyButton: {
    backgroundColor: C.primary,
    borderRadius: 12,
    paddingHorizontal: 24,
    paddingVertical: 12,
    marginTop: 20,
  },

  emptyButtonText: {
    fontFamily: F.bold,
    fontSize: 12,
    color: C.white,
  },

  infoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.blue,
    borderRadius: 14,
    padding: 15,
    gap: 10,
    marginTop: 14,
  },

  infoText: {
    flex: 1,
    fontFamily: F.medium,
    fontSize: 11,
    color: C.primary,
    lineHeight: 18,
  },

  footer: {
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: C.border,
    marginTop: 28,
    paddingTop: 20,
  },

  footerText: {
    fontFamily: F.bold,
    fontSize: 11,
    color: C.primary,
  },

  footerSubtext: {
    fontFamily: F.medium,
    fontSize: 10,
    color: C.secondary,
    marginTop: 4,
  },

  pressed: {
    opacity: 0.65,
  },

  disabled: {
    opacity: 0.45,
  },
});
