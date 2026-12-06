import { Bell as RemoteNoticeIcon } from 'lucide-react-native';


import {
  View,
  Text,
  Pressable,
  StyleSheet,
} from 'react-native';

import {
  ClipboardList,
  RefreshCw,
  ClipboardCheck,
  CheckCircle2,
  ShieldCheck,
  AlertCircle,
  ArrowRight,
  CheckCheck,
  Clock,
  Bell,
} from 'lucide-react-native';

import {
  formatNotificationDate,
} from '../../services/notification.service';

import type {
  OperatorNotification,
  NotificationType,
} from '../../types/notification';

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
  warning: '#F2EBD8',
  success: '#52775C',
  neutral: '#EEEFE6',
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
// PROPIEDADES
// ==========================================

interface NotificationCardProps {
  notification: OperatorNotification;

  onPress?: (
    notification: OperatorNotification
  ) => void;

  onMarkAsRead?: (
    notificationId: string
  ) => void;

  disabled?: boolean;
}

// ==========================================
// CONFIGURACIÓN VISUAL
// ==========================================

const VISUALS: Record<
  NotificationType,
  {
    icon: typeof Bell;
    background: string;
    color: string;
  }
> = {

  remote_notice: {
    icon: RemoteNoticeIcon,
    background: '#F1F5F9',
    color: '#64748B',
  },

  task_assigned: {
    icon: ClipboardList,
    background: C.blue,
    color: C.primary,
  },

  task_started: {
    icon: RefreshCw,
    background: C.blue,
    color: C.primary,
  },

  task_review: {
    icon: ClipboardCheck,
    background: C.warning,
    color: C.primary,
  },

  task_completed: {
    icon: CheckCircle2,
    background: C.green,
    color: C.success,
  },

  quality_approved: {
    icon: ShieldCheck,
    background: C.green,
    color: C.success,
  },

  quality_rejected: {
    icon: AlertCircle,
    background: C.dangerLight,
    color: C.danger,
  },
};

// ==========================================
// COMPONENTE PRINCIPAL
// ==========================================

export default function NotificationCard({
  notification,
  onPress,
  onMarkAsRead,
  disabled = false,
}: NotificationCardProps) {

  const visual =
    VISUALS[notification.type] ?? {
      icon: Bell,
      background: C.neutral,
      color: C.primary,
    };

  const NotificationIcon = visual.icon;

  const unread = !notification.isRead;

  const important =
    notification.priority === 'important';

  const urgent =
    notification.priority === 'urgent';

  const canOpenTask = Boolean(
    (notification.taskId || notification.orderId) && onPress
  );

  const canMarkAsRead = Boolean(
    unread && onMarkAsRead
  );

  function handleOpenTask() {
    if (disabled || !canOpenTask) {
      return;
    }

    onPress?.(notification);
  }

  function handleMarkAsRead() {
    if (disabled || !canMarkAsRead) {
      return;
    }

    onMarkAsRead?.(notification.id);
  }

  return (
    <View
      style={[
        styles.card,
        unread && styles.unreadCard,
        urgent && unread && styles.urgentCard,
      ]}
    >

      {/* CONTENIDO PRINCIPAL */}

      <View style={styles.content}>

        <View
          style={[
            styles.iconContainer,
            {
              backgroundColor:
                visual.background,
            },
          ]}
        >
          <NotificationIcon
            size={25}
            color={visual.color}
            strokeWidth={1.9}
          />
        </View>

        <View style={styles.information}>

          {/* TÍTULO */}

          <View style={styles.titleRow}>

            <Text
              style={[
                styles.title,
                unread && styles.unreadTitle,
              ]}
            >
              {notification.title}
            </Text>

            {unread && (
              <View
                accessible
                accessibilityLabel="Notificación sin leer"
                style={[
                  styles.unreadDot,
                  urgent && styles.urgentDot,
                ]}
              />
            )}

          </View>

          {/* MENSAJE */}

          <Text style={styles.message}>
            {notification.message}
          </Text>

          {/* CÓDIGO DEL PEDIDO */}

          {notification.orderCode && (
            <View style={styles.codeContainer}>
              <Text style={styles.codeText}>
                {notification.orderCode}
              </Text>
            </View>
          )}

          {/* FECHA Y PRIORIDAD */}

          <View style={styles.metadata}>

            <View style={styles.dateContainer}>

              <Clock
                size={13}
                color={C.secondary}
              />

              <Text style={styles.dateText}>
                {formatNotificationDate(
                  notification.createdAt
                )}
              </Text>

            </View>

            {(important || urgent) && (
              <View
                style={[
                  styles.priorityContainer,
                  urgent
                    ? styles.urgentPriority
                    : styles.importantPriority,
                ]}
              >

                {urgent && (
                  <AlertCircle
                    size={12}
                    color={C.danger}
                  />
                )}

                <Text
                  style={[
                    styles.priorityText,
                    urgent
                      ? styles.urgentText
                      : styles.importantText,
                  ]}
                >
                  {urgent
                    ? 'Urgente'
                    : 'Importante'}
                </Text>

              </View>
            )}

          </View>

        </View>

      </View>

      {/* SEPARADOR */}

      <View style={styles.divider} />

      {/* ACCIONES */}

      <View style={styles.actions}>

        {canOpenTask ? (
          <Pressable
            disabled={disabled}
            onPress={handleOpenTask}
            accessibilityRole="button"
            accessibilityLabel={
              `Ver pedido ${
                notification.orderCode ?? ''
              }`
            }
            style={({ pressed }) => [
              styles.actionButton,
              pressed && styles.pressed,
              disabled && styles.disabled,
            ]}
          >

            <Text style={styles.openText}>
              Ver pedido
            </Text>

            <ArrowRight
              size={15}
              color={C.primary}
            />

          </Pressable>
        ) : (
          <View style={styles.spacer} />
        )}

        {/* ESTADO DE LECTURA */}

        {unread ? (
          <Pressable
            disabled={
              disabled || !canMarkAsRead
            }
            onPress={handleMarkAsRead}
            accessibilityRole="button"
            accessibilityLabel="Marcar notificación como leída"
            style={({ pressed }) => [
              styles.actionButton,
              pressed && styles.pressed,
              (
                disabled || !canMarkAsRead
              ) && styles.disabled,
            ]}
          >

            <CheckCheck
              size={17}
              color={C.success}
            />

            <Text style={styles.readActionText}>
              Marcar como leída
            </Text>

          </Pressable>
        ) : (
          <View style={styles.readStatus}>

            <CheckCheck
              size={17}
              color={C.accent}
            />

            <Text style={styles.readStatusText}>
              Leída
            </Text>

          </View>
        )}

      </View>

    </View>
  );
}

// ==========================================
// ESTILOS
// ==========================================

const styles = StyleSheet.create({

  card: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 22,
    padding: 15,
    marginBottom: 12,
    shadowColor: C.primary,
    shadowOffset: {
      width: 0,
      height: 3,
    },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },

  unreadCard: {
    borderColor: C.accent,
    backgroundColor: '#FCFDF8',
  },

  urgentCard: {
    borderColor: '#D8A49D',
  },

  content: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },

  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },

  information: {
    flex: 1,
    minWidth: 0,
  },

  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },

  title: {
    flex: 1,
    color: C.primary,
    fontFamily: F.semibold,
    fontSize: 14,
    lineHeight: 21,
  },

  unreadTitle: {
    fontFamily: F.extraBold,
  },

  unreadDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: C.accent,
    marginTop: 6,
  },

  urgentDot: {
    backgroundColor: C.danger,
  },

  message: {
    color: C.secondary,
    fontFamily: F.medium,
    fontSize: 12,
    lineHeight: 19,
    marginTop: 5,
  },

  codeContainer: {
    alignSelf: 'flex-start',
    backgroundColor: C.blue,
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginTop: 9,
  },

  codeText: {
    color: C.primary,
    fontFamily: F.bold,
    fontSize: 10,
  },

  metadata: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 10,
    rowGap: 6,
    marginTop: 10,
  },

  dateContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },

  dateText: {
    color: C.secondary,
    fontFamily: F.medium,
    fontSize: 10,
  },

  priorityContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 6,
  },

  importantPriority: {
    backgroundColor: C.green,
  },

  urgentPriority: {
    backgroundColor: C.dangerLight,
  },

  priorityText: {
    fontFamily: F.bold,
    fontSize: 10,
  },

  importantText: {
    color: C.success,
  },

  urgentText: {
    color: C.danger,
  },

  divider: {
    height: 1,
    backgroundColor: C.border,
    marginTop: 13,
    marginBottom: 5,
  },

  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },

  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 44,
    paddingHorizontal: 5,
    paddingVertical: 8,
    borderRadius: 8,
  },

  openText: {
    color: C.primary,
    fontFamily: F.bold,
    fontSize: 11,
  },

  readActionText: {
    color: C.success,
    fontFamily: F.semibold,
    fontSize: 11,
  },

  readStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 8,
  },

  readStatusText: {
    color: C.secondary,
    fontFamily: F.medium,
    fontSize: 11,
  },

  spacer: {
    flex: 1,
  },

  pressed: {
    opacity: 0.65,
    backgroundColor: C.background,
  },

  disabled: {
    opacity: 0.45,
  },
});
