
import type { ReactNode } from 'react';

import {
  Pressable,
  Text,
  ActivityIndicator,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import {
  DESIGN_COLORS as C,
  DESIGN_FONTS as F,
} from '../../constants/designSystem';

import {
  ACCESSIBILITY,
  getButtonAccessibilityState,
} from '../../constants/accessibility';

// ==========================================
// PROPIEDADES
// ==========================================

interface Props {
  title: string;

  onPress: () => void;

  variant?:
    | 'primary'
    | 'secondary'
    | 'outline'
    | 'danger';

  loading?: boolean;

  disabled?: boolean;

  icon?: ReactNode;

  rightIcon?: ReactNode;

  style?: StyleProp<ViewStyle>;

  accessibilityLabel?: string;

  accessibilityHint?: string;

  loadingLabel?: string;
}

// ==========================================
// CONFIGURACIÓN VISUAL
// ==========================================

const VARIANTS = {
  primary: {
    background: C.primary,
    border: C.primary,
    text: C.white,
  },

  secondary: {
    background: C.green,
    border: C.green,
    text: C.primary,
  },

  outline: {
    background: 'transparent',
    border: C.border,
    text: C.primary,
  },

  danger: {
    background: C.danger,
    border: C.danger,
    text: C.white,
  },
};

// ==========================================
// BOTÓN PRINCIPAL
// ==========================================

export default function AppButton({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  icon,
  rightIcon,
  style,
  accessibilityLabel,
  accessibilityHint,
  loadingLabel = 'Procesando...',
}: Props) {

  const blocked = loading || disabled;

  const colors = VARIANTS[variant];

  const label = accessibilityLabel ?? title;

  return (
    <Pressable
      accessibilityRole="button"

      accessibilityLabel={
        loading
          ? `${label}, procesando`
          : label
      }

      accessibilityHint={accessibilityHint}

      accessibilityState={
        getButtonAccessibilityState(
          disabled,
          loading
        )
      }

      disabled={blocked}

      onPress={onPress}

      style={({ pressed }) => [
        styles.button,

        {
          backgroundColor: colors.background,
          borderColor: colors.border,
        },

        style,

        pressed &&
          !blocked &&
          styles.pressed,

        blocked && styles.disabled,
      ]}
    >

      {loading ? (

        <ActivityIndicator
          size="small"
          color={colors.text}
        />

      ) : (

        icon

      )}

      <Text
        style={[
          styles.title,
          { color: colors.text },
        ]}
      >
        {loading ? loadingLabel : title}
      </Text>

      {!loading && rightIcon}

    </Pressable>
  );
}

// ==========================================
// ESTILOS
// ==========================================

const styles = StyleSheet.create({
  button: {
    minHeight: Math.max(
      54,
      ACCESSIBILITY.minTouchTarget
    ),

    paddingHorizontal: 16,

    paddingVertical: 12,

    borderRadius: 12,

    borderWidth: 1,

    flexDirection: 'row',

    alignItems: 'center',

    justifyContent: 'center',

    gap: 10,
  },

  title: {
    fontFamily: F.bold,

    fontSize: 13,

    textAlign: 'center',

    flexShrink: 1,
  },

  pressed: {
    opacity: 0.75,
  },

  disabled: {
    opacity: 0.65,
  },
});
