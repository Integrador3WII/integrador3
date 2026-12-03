
import {
  View,
  Text,
  StyleSheet,
} from 'react-native';

import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
} from 'lucide-react-native';

import {
  DESIGN_COLORS as C,
  DESIGN_FONTS as F,
} from '../../constants/designSystem';

// ==========================================
// PROPIEDADES
// ==========================================

interface Props {
  message: string;

  title?: string;

  variant?:
    | 'success'
    | 'error'
    | 'warning'
    | 'info';
}

// ==========================================
// CONFIGURACIÓN
// ==========================================

const CONFIG = {
  success: {
    background: C.successLight,
    color: C.success,
    icon: CheckCircle2,
    title: 'Operación exitosa',
  },

  error: {
    background: C.dangerLight,
    color: C.danger,
    icon: AlertCircle,
    title: 'Error',
  },

  warning: {
    background: C.warningLight,
    color: C.warning,
    icon: AlertTriangle,
    title: 'Advertencia',
  },

  info: {
    background: C.blue,
    color: C.primary,
    icon: Info,
    title: 'Información',
  },
};

// ==========================================
// MENSAJE ACCESIBLE
// ==========================================

export default function AppFeedback({
  message,
  title,
  variant = 'info',
}: Props) {

  if (!message.trim()) {
    return null;
  }

  const config = CONFIG[variant];

  const Icon = config.icon;

  const feedbackTitle =
    title ?? config.title;

  return (
    <View
      accessible={true}

      accessibilityRole="alert"

      accessibilityLiveRegion={
        variant === 'error'
          ? 'assertive'
          : 'polite'
      }

      accessibilityLabel={
        `${feedbackTitle}. ${message}`
      }

      style={[
        styles.container,
        {
          backgroundColor:
            config.background,
        },
      ]}
    >

      <Icon
        size={22}
        color={config.color}
      />

      <View style={styles.content}>

        <Text style={styles.title}>
          {feedbackTitle}
        </Text>

        <Text style={styles.message}>
          {message}
        </Text>

      </View>

    </View>
  );
}

// ==========================================
// ESTILOS
// ==========================================

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',

    alignItems: 'flex-start',

    padding: 14,

    borderRadius: 12,

    gap: 10,
  },

  content: {
    flex: 1,

    minWidth: 0,

    gap: 4,
  },

  title: {
    fontFamily: F.bold,

    fontSize: 13,

    color: C.primary,
  },

  message: {
    fontFamily: F.medium,

    fontSize: 12,

    color: C.primary,
  },
});
