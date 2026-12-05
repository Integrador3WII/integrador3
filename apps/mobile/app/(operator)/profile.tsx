import ResponsiveGrid from '../../src/components/ui/ResponsiveGrid';

import { ROUTES as TEXTILFLOW_ROUTES } from '../../src/navigation/routes';


import { useState } from 'react';
import { getInitials } from '../../src/utils/getInitials';
import {
  View,
  Text,
  Pressable,
  ScrollView,
  Modal,
  StyleSheet,
} from 'react-native';

import { useRouter } from 'expo-router';

import {
  SafeAreaView,
} from 'react-native-safe-area-context';

import {
  ArrowLeft,
  User,
  Mail,
  ShieldCheck,
  Fingerprint,
  ClipboardList,
  CheckCircle2,
  Bell,
  LogOut,
  X,
} from 'lucide-react-native';

import {
  useAuth,
} from '../../src/context/AuthContext';

import {
  useTasks,
} from '../../src/context/TaskContext';

import {
  useNotifications,
} from '../../src/context/NotificationContext';

import {
  AppButton,
  AppCard,
  LoadingState,
  ErrorState,
} from '../../src/components/ui';

import {
  DESIGN_COLORS as C,
  DESIGN_FONTS as F,
  DESIGN_LAYOUT as L,
  DESIGN_RADIUS as R,
} from '../../src/constants/designSystem';

// ==========================================
// PANTALLA DE PERFIL
// ==========================================

export default function ProfileScreen() {

  const router = useRouter();

  const {
    operator,
    logout,
    isLoading,
  } = useAuth();

  const {
    tasks,
    inspections,
    isLoading: tasksLoading,
    error: tasksError,
  } = useTasks();

  const {
    unreadCount,
    isLoading: notificationsLoading,
    error: notificationsError,
  } = useNotifications();

  const [confirmVisible, setConfirmVisible] =
    useState(false);

  const [loggingOut, setLoggingOut] =
    useState(false);

  const [logoutError, setLogoutError] =
    useState('');

  // ==========================================
  // NAVEGACIÓN
  // ==========================================

  function goBack() {

    if (loggingOut) {
      return;
    }

    if (router.canGoBack()) {

      router.back();

    } else {

      router.replace(TEXTILFLOW_ROUTES.home);

    }

  }

  // ==========================================
  // CIERRE DE SESIÓN
  // ==========================================

  async function handleLogout() {

    if (loggingOut) {
      return;
    }

    setLoggingOut(true);
    setLogoutError('');

    try {

      await logout();

      setConfirmVisible(false);

      router.replace(TEXTILFLOW_ROUTES.login);

    } catch (error) {

      setLogoutError(
        error instanceof Error
          ? error.message
          : 'No se pudo cerrar la sesión.'
      );

    } finally {

      setLoggingOut(false);

    }

  }

  // ==========================================
  // VALIDACIÓN DE SESIÓN
  // ==========================================

  if (isLoading) {

    return (
      <SafeAreaView style={styles.safeArea}>

        <LoadingState
          fullScreen
          title="Cargando perfil"
          description="Recuperando tu información..."
        />

      </SafeAreaView>
    );

  }

  if (
    !operator ||
    operator.role !== 'operator' ||
    !operator.isActive
  ) {

    return (
      <SafeAreaView style={styles.center}>

        <ErrorState
          title="Perfil no disponible"
          description="No existe una sesión activa de operador."
          secondaryLabel="Ir al inicio de sesión"
          onSecondaryAction={() =>
            router.replace(TEXTILFLOW_ROUTES.login)
          }
        />

      </SafeAreaView>
    );

  }

  // ==========================================
  // INFORMACIÓN DEL OPERADOR
  // ==========================================

  const assignedTasks = tasks.filter(
    (task) =>
      task.operatorId === operator.id
  );

  const completedTasks = assignedTasks.filter(
    (task) =>
      task.status === 'completed'
  );

  const assignedTaskIds = new Set(
    assignedTasks.map((task) => task.id)
  );

  const ownInspections = inspections.filter(
    (inspection) =>
      inspection.operatorId === operator.id &&
      assignedTaskIds.has(inspection.taskId)
  );

  const taskDataUnavailable =
    tasksLoading || !!tasksError;

  const notificationDataUnavailable =
    notificationsLoading ||
    !!notificationsError;

  function formatCount(
    value: number,
    unavailable = false
  ) {

    return unavailable
      ? '—'
      : String(value).padStart(2, '0');

  }

  // ==========================================
  // INTERFAZ PRINCIPAL
  // ==========================================

  return (
    <SafeAreaView style={styles.safeArea}>

      <View style={styles.shell}>

        {/* ENCABEZADO */}

        <View style={styles.header}>

          <Pressable
            onPress={goBack}
            accessibilityRole="button"
            accessibilityLabel="Volver"
            style={styles.backButton}
          >

            <ArrowLeft
              size={22}
              color={C.primary}
            />

          </Pressable>

          <View style={{ flex: 1 }}>

            <Text style={styles.brand}>
              textilflow.
            </Text>

            <Text style={styles.caption}>
              Mi espacio / Mi perfil
            </Text>

          </View>

        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.content}
        >

          {/* IDENTIFICADOR */}

          <View style={styles.eyebrow}>

            <View style={styles.dot} />

            <Text style={styles.eyebrowText}>
              MI CUENTA
            </Text>

          </View>

          {/* PERFIL PRINCIPAL */}

          <View style={styles.hero}>

            <View style={styles.avatar}>

              <Text style={styles.avatarText}>
                {getInitials(operator.fullName)}
              </Text>

            </View>

            <Text style={styles.heroTitle}>
              {operator.fullName}
            </Text>

            <Text style={styles.heroDescription}>
              Operador de producción
            </Text>

            <View style={styles.activeBadge}>

              <CheckCircle2
                size={16}
                color={C.success}
              />

              <Text style={styles.activeText}>
                Cuenta activa
              </Text>

            </View>

          </View>

          {/* INFORMACIÓN PERSONAL */}

          <Text style={styles.sectionTitle}>
            Información personal
          </Text>

          <AppCard>

            <ProfileRow
              icon={User}
              label="Nombre completo"
              value={operator.fullName}
            />

            <ProfileRow
              icon={Mail}
              label="Correo electrónico"
              value={operator.email}
            />

            <ProfileRow
              icon={ShieldCheck}
              label="Rol de usuario"
              value="Operador"
            />

            <ProfileRow
              icon={Fingerprint}
              label="Identificador"
              value={operator.id}
            />

          </AppCard>

          {/* ACTIVIDAD DEL OPERADOR */}

          <Text style={styles.sectionTitle}>
            Mi actividad
          </Text>

          <ResponsiveGrid>

<ProfileStat
              icon={ClipboardList}
              label="Tareas asignadas"
              value={formatCount(
                assignedTasks.length,
                taskDataUnavailable
              )}
            />

<ProfileStat
              icon={CheckCircle2}
              label="Finalizadas"
              value={formatCount(
                completedTasks.length,
                taskDataUnavailable
              )}
            />

<ProfileStat
              icon={ShieldCheck}
              label="Inspecciones"
              value={formatCount(
                ownInspections.length,
                taskDataUnavailable
              )}
            />

<ProfileStat
              icon={Bell}
              label="Avisos sin leer"
              value={formatCount(
                unreadCount,
                notificationDataUnavailable
              )}
            />

</ResponsiveGrid>

          {(!!tasksError ||
            !!notificationsError) && (

            <Text style={styles.errorText}>
              Algunos datos de actividad
              no están disponibles.
            </Text>

          )}

          {/* ACCESOS RÁPIDOS */}

          <AppButton
            title="Ver mis tareas"
            variant="secondary"
            icon={
              <ClipboardList
                size={20}
                color={C.primary}
              />
            }
            onPress={() =>
              router.push(TEXTILFLOW_ROUTES.tasks)
            }
          />

          <AppButton
            title="Ver notificaciones"
            variant="outline"
            icon={
              <Bell
                size={20}
                color={C.primary}
              />
            }
            onPress={() =>
              router.push(
                TEXTILFLOW_ROUTES.notifications
              )
            }
          />

          {/* SEGURIDAD */}

          <Text style={styles.sectionTitle}>
            Seguridad de la cuenta
          </Text>

          <AppCard variant="info">

            <View style={styles.securityRow}>

              <ShieldCheck
                size={30}
                color={C.primary}
              />

              <View style={styles.infoContent}>

                <Text style={styles.infoValue}>
                  Acceso de operador
                </Text>

                <Text style={styles.description}>
                  Tu acceso está limitado a las
                  tareas asignadas a tu cuenta.
                </Text>

              </View>

            </View>

          </AppCard>

          {/* CERRAR SESIÓN */}

          <AppButton
            title="Cerrar sesión"
            variant="danger"
            disabled={loggingOut}
            icon={
              <LogOut
                size={20}
                color={C.white}
              />
            }
            onPress={() => {
              setLogoutError('');
              setConfirmVisible(true);
            }}
          />

          <Text style={styles.footer}>
            Textilflow · Hecho para que todo fluya.
          </Text>

        </ScrollView>

        {/* CONFIRMACIÓN DE CIERRE */}

        <Modal
          visible={confirmVisible}
          transparent
          animationType="fade"
          onRequestClose={() => {

            if (!loggingOut) {
              setConfirmVisible(false);
            }

          }}
        >

          <View style={styles.overlay}>

            <View
              style={styles.modal}
              accessibilityViewIsModal
            >

              <View style={styles.modalHeader}>

                <Text style={styles.sectionTitle}>
                  Cerrar sesión
                </Text>

                <Pressable
                  disabled={loggingOut}
                  accessibilityRole="button"
                  accessibilityLabel="Cerrar confirmación"
                  onPress={() =>
                    setConfirmVisible(false)
                  }
                >

                  <X
                    size={24}
                    color={C.primary}
                  />

                </Pressable>

              </View>

              <Text style={styles.description}>
                ¿Estás seguro de que deseas
                cerrar tu sesión?
              </Text>

              <Text style={styles.caption}>
                Tus tareas, inspecciones y
                evidencias guardadas se conservarán.
              </Text>

              {!!logoutError && (

                <Text
                  style={styles.errorText}
                  accessibilityLiveRegion="polite"
                >
                  {logoutError}
                </Text>

              )}

              <AppButton
                title="Confirmar cierre"
                variant="danger"
                loading={loggingOut}
                onPress={() =>
                  void handleLogout()
                }
              />

              <AppButton
                title="Cancelar"
                variant="secondary"
                disabled={loggingOut}
                onPress={() =>
                  setConfirmVisible(false)
                }
              />

            </View>

          </View>

        </Modal>

      </View>

    </SafeAreaView>
  );

}

// ==========================================
// FILA DE INFORMACIÓN
// ==========================================

function ProfileRow({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof User;
  label: string;
  value: string;
}) {

  return (
    <View style={styles.infoRow}>

      <View style={styles.infoIcon}>

        <Icon
          size={22}
          color={C.primary}
          strokeWidth={1.7}
        />

      </View>

      <View style={styles.infoContent}>

        <Text style={styles.caption}>
          {label}
        </Text>

        <Text
          selectable
          style={styles.infoValue}
        >
          {value}
        </Text>

      </View>

    </View>
  );

}

// ==========================================
// TARJETA ESTADÍSTICA
// ==========================================

function ProfileStat({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof User;
  label: string;
  value: string;
}) {

  return (
    <AppCard style={styles.statCard}>

      <Icon
        size={24}
        color={C.accent}
      />

      <Text style={styles.statValue}>
        {value}
      </Text>

      <Text style={styles.statLabel}>
        {label}
      </Text>

    </AppCard>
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
    maxWidth: L.maxWidth,
    alignSelf: 'center',
  },

  center: {
    flex: 1,
    backgroundColor: C.background,
    justifyContent: 'center',
    padding: 20,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.surface,
    padding: 18,
    gap: 13,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },

  backButton: {
    width: 48,
    height: 48,
    borderRadius: R.md,
    backgroundColor: C.neutral,
    alignItems: 'center',
    justifyContent: 'center',
  },

  brand: {
    fontFamily: F.extraBold,
    fontSize: 16,
    color: C.primary,
  },

  caption: {
    fontFamily: F.medium,
    fontSize: 11,
    lineHeight: 17,
    color: C.textSecondary,
  },

  content: {
    padding: 20,
    paddingTop: 26,
    paddingBottom: 35,
    gap: 20,
  },

  eyebrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  dot: {
    width: 7,
    height: 7,
    borderRadius: 5,
    backgroundColor: C.accent,
  },

  eyebrowText: {
    fontFamily: F.bold,
    fontSize: 10,
    letterSpacing: 1.4,
    color: C.textSecondary,
  },

  hero: {
    backgroundColor: C.primary,
    borderRadius: R.xl,
    padding: 28,
    alignItems: 'center',
    gap: 12,
  },

  avatar: {
    width: 88,
    height: 88,
    borderRadius: R.full,
    backgroundColor: C.green,
    alignItems: 'center',
    justifyContent: 'center',
  },

  avatarText: {
    fontFamily: F.extraBold,
    fontSize: 30,
    color: C.primary,
  },

  heroTitle: {
    fontFamily: F.extraBold,
    fontSize: 26,
    color: C.white,
    textAlign: 'center',
  },

  heroDescription: {
    fontFamily: F.medium,
    fontSize: 13,
    color: '#DCE8EB',
    textAlign: 'center',
  },

  activeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.green,
    borderRadius: R.full,
    paddingHorizontal: 13,
    paddingVertical: 8,
    gap: 7,
  },

  activeText: {
    fontFamily: F.bold,
    fontSize: 11,
    color: C.success,
  },

  sectionTitle: {
    fontFamily: F.extraBold,
    fontSize: 19,
    color: C.primary,
    flexShrink: 1,
  },

  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },

  infoIcon: {
    width: 46,
    height: 46,
    borderRadius: R.md,
    backgroundColor: C.neutral,
    alignItems: 'center',
    justifyContent: 'center',
  },

  infoContent: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },

  infoValue: {
    fontFamily: F.bold,
    fontSize: 13,
    color: C.primary,
  },

  statsRow: {
    flexDirection: 'row',
    gap: 12,
  },

  statCard: {
    flex: 1,
    minWidth: 0,
    gap: 8,
    padding: 16,
  },

  statValue: {
    fontFamily: F.extraBold,
    fontSize: 30,
    color: C.primary,
  },

  statLabel: {
    fontFamily: F.medium,
    fontSize: 11,
    color: C.textSecondary,
  },

  securityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },

  description: {
    fontFamily: F.medium,
    fontSize: 13,
    lineHeight: 21,
    color: C.textSecondary,
  },

  errorText: {
    fontFamily: F.medium,
    fontSize: 12,
    lineHeight: 19,
    color: C.danger,
  },

  footer: {
    fontFamily: F.medium,
    fontSize: 11,
    color: C.textSecondary,
    textAlign: 'center',
    paddingVertical: 15,
  },

  overlay: {
    flex: 1,
    backgroundColor: C.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },

  modal: {
    width: '100%',
    maxWidth: L.modalMaxWidth,
    backgroundColor: C.surface,
    borderRadius: R.xl,
    padding: 24,
    gap: 17,
  },

  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },

});
