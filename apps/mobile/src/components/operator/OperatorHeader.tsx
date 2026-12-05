
import {
  View,
  Text,
  Pressable,
  StyleSheet,
} from 'react-native';

import { Bell } from 'lucide-react-native';

import { getInitials } from '../../utils/getInitials';

import { useAuth } from '../../context/AuthContext';

import {
  useNotifications,
} from '../../context/NotificationContext';

import {
  useOperatorNavigation,
} from '../../navigation';

import {
  useResponsive,
} from '../../hooks/useResponsive';

import {
  DESIGN_COLORS as C,
  DESIGN_FONTS as F,
} from '../../constants/designSystem';

// ==========================================
// PROPIEDADES
// ==========================================

interface Props {

  page?: string;

  onNotifications?: () => void;

  onProfile?: () => void;

}

// ==========================================
// ENCABEZADO RESPONSIVE
// ==========================================

export default function OperatorHeader({

  page = 'Inicio',

  onNotifications,

  onProfile,

}: Props) {

  const {
    goProfile,
    goNotifications,
  } = useOperatorNavigation();

  const { operator } = useAuth();

  const {
    unreadCount,
    isLoading,
    error,
  } = useNotifications();

  const {
    isCompact,
    fontScale,
    screenPadding,
  } = useResponsive();

  const compactHeader =
    isCompact || fontScale >= 1.3;

  const initials = getInitials(
    operator?.fullName ?? ''
  );

  const showBadge =
    !isLoading &&
    !error &&
    unreadCount > 0;

  // ========================================
  // ABRIR NOTIFICACIONES
  // ========================================

  function openNotifications() {

    if (onNotifications) {

      onNotifications();

      return;

    }

    goNotifications();

  }

  // ========================================
  // INTERFAZ
  // ========================================

  return (

    <View
      style={[
        styles.header,
        {
          paddingHorizontal: screenPadding,
          paddingVertical: compactHeader ? 12 : 18,
          gap: compactHeader ? 8 : 12,
        },
      ]}
    >

      {/* MARCA Y UBICACIÓN */}

      <View style={styles.breadcrumb}>

        <Text style={styles.brand}>

          textilflow.

        </Text>

        <Text style={styles.page}>

          {compactHeader
            ? page
            : `Mi espacio / ${page}`}

        </Text>

      </View>

      {/* NOTIFICACIONES */}

      <Pressable

        style={({ pressed }) => [

          styles.notification,

          pressed && styles.pressed,

        ]}

        onPress={openNotifications}

        accessibilityRole="button"

        accessibilityLabel={
          showBadge
            ? `Notificaciones, ${unreadCount} sin leer`
            : 'Notificaciones'
        }

      >

        <Bell
          size={21}
          color={C.primary}
        />

        {showBadge && (

          <View style={styles.badge}>

            <Text style={styles.badgeText}>

              {unreadCount > 99
                ? '99+'
                : unreadCount}

            </Text>

          </View>

        )}

      </Pressable>

      {/* PERFIL */}

      <Pressable

        style={({ pressed }) => [

          styles.avatar,

          pressed && styles.pressed,

        ]}

        onPress={onProfile ?? goProfile}

        accessibilityRole="button"

        accessibilityLabel={
          `Perfil de ${operator?.fullName ?? 'operador'}`
        }

      >

        <Text style={styles.initials}>

          {initials}

        </Text>

      </Pressable>

    </View>

  );

}

// ==========================================
// ESTILOS
// ==========================================

const styles = StyleSheet.create({

  header: {

    backgroundColor: C.surface,

    flexDirection: 'row',

    alignItems: 'center',

    borderBottomWidth: 1,

    borderBottomColor: C.border,

  },

  breadcrumb: {

    flex: 1,

    minWidth: 0,

    gap: 3,

  },

  brand: {

    fontFamily: F.extraBold,

    fontSize: 14,

    color: C.primary,

  },

  page: {

    fontFamily: F.medium,

    fontSize: 11,

    color: C.textSecondary,

    flexShrink: 1,

  },

  notification: {

    width: 48,

    height: 48,

    borderRadius: 24,

    borderWidth: 1,

    borderColor: C.border,

    alignItems: 'center',

    justifyContent: 'center',

    flexShrink: 0,

  },

  avatar: {

    width: 48,

    height: 48,

    borderRadius: 24,

    backgroundColor: C.green,

    alignItems: 'center',

    justifyContent: 'center',

    flexShrink: 0,

  },

  initials: {

    fontFamily: F.bold,

    fontSize: 13,

    color: C.primary,

  },

  badge: {

    position: 'absolute',

    top: -4,

    right: -4,

    minWidth: 21,

    minHeight: 21,

    paddingHorizontal: 4,

    paddingVertical: 2,

    borderRadius: 12,

    backgroundColor: C.primary,

    borderWidth: 2,

    borderColor: C.surface,

    alignItems: 'center',

    justifyContent: 'center',

  },

  badgeText: {

    color: C.white,

    fontFamily: F.bold,

    fontSize: 9,

  },

  pressed: {

    opacity: 0.65,

  },

});
