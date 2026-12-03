
import type {
  ReactNode,
} from 'react';

import {
  Pressable,
  ActivityIndicator,
  StyleSheet,

  type StyleProp,
  type ViewStyle,

} from 'react-native';

import {
  DESIGN_COLORS as C,
} from '../../constants/designSystem';

import {
  ACCESSIBILITY,
  getButtonAccessibilityState,
} from '../../constants/accessibility';

// ==========================================
// PROPIEDADES
// ==========================================

interface Props {

  icon: ReactNode;

  label: string;

  hint?: string;

  onPress: () => void;

  disabled?: boolean;

  loading?: boolean;

  variant?:
    | 'default'
    | 'primary'
    | 'transparent'
    | 'danger';

  style?: StyleProp<ViewStyle>;

}

// ==========================================
// BOTÓN ACCESIBLE
// ==========================================

export default function AppIconButton({

  icon,

  label,

  hint,

  onPress,

  disabled = false,

  loading = false,

  variant = 'default',

  style,

}: Props) {

  const blocked = disabled || loading;

  const spinnerColor =

    variant === 'primary' ||
    variant === 'danger'

      ? C.white

      : C.primary;

  return (

    <Pressable

      accessibilityRole="button"

      accessibilityLabel={label}

      accessibilityHint={hint}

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

        styles[variant],

        style,

        pressed &&
          !blocked &&
          styles.pressed,

        blocked &&
          styles.disabled,

      ]}

    >

      {loading ? (

        <ActivityIndicator

          size="small"

          color={spinnerColor}

        />

      ) : (

        icon

      )}

    </Pressable>

  );

}

// ==========================================
// ESTILOS
// ==========================================

const styles = StyleSheet.create({

  button: {

    minWidth: ACCESSIBILITY.minTouchTarget,

    minHeight: ACCESSIBILITY.minTouchTarget,

    borderRadius: 14,

    alignItems: 'center',

    justifyContent: 'center',

    flexShrink: 0,

  },

  default: {

    backgroundColor: C.surface,

    borderWidth: 1,

    borderColor: C.border,

  },

  primary: {

    backgroundColor: C.primary,

  },

  transparent: {

    backgroundColor: 'transparent',

  },

  danger: {

    backgroundColor: C.danger,

  },

  pressed: {

    opacity: 0.65,

  },

  disabled: {

    opacity: 0.5,

  },

});
