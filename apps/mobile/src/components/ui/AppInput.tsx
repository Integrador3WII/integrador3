
import {
  useState,
  type ReactNode,
} from 'react';

import {
  View,
  Text,
  TextInput,
  StyleSheet,

  type TextInputProps,
  type StyleProp,
  type ViewStyle,

} from 'react-native';

import {
  DESIGN_COLORS as C,
  DESIGN_FONTS as F,
} from '../../constants/designSystem';

// ==========================================
// PROPIEDADES
// ==========================================

interface Props extends TextInputProps {

  label?: string;

  error?: string;

  helperText?: string;

  icon?: ReactNode;

  rightIcon?: ReactNode;

  containerStyle?: StyleProp<ViewStyle>;

}

// ==========================================
// COMPONENTE PRINCIPAL
// ==========================================

export default function AppInput({

  label,

  error,

  helperText,

  icon,

  rightIcon,

  containerStyle,

  style,

  editable = true,

  multiline = false,

  accessibilityLabel,

  accessibilityHint,

  accessibilityState,

  onFocus,

  onBlur,

  ...rest

}: Props) {

  const [focused, setFocused] =
    useState(false);

  const hasError =
    Boolean(error?.trim());

  const fieldLabel =

    accessibilityLabel ||

    label ||

    rest.placeholder ||

    'Campo de texto';

  const fieldHint = [

    accessibilityHint,

    helperText,

    hasError
      ? `Error: ${error}`
      : undefined,

  ]
    .filter(Boolean)
    .join('. ');

  return (

    <View
      style={[
        styles.container,
        containerStyle,
      ]}
    >

      {/* ETIQUETA */}

      {label && (

        <Text style={styles.label}>

          {label}

        </Text>

      )}

      {/* CAMPO DE TEXTO */}

      <View
        style={[

          styles.inputContainer,

          multiline &&
            styles.multilineContainer,

          focused &&
            styles.focused,

          hasError &&
            styles.errorBorder,

          !editable &&
            styles.disabled,

        ]}
      >

        {icon && (

          <View style={styles.icon}>

            {icon}

          </View>

        )}

        <TextInput

          {...rest}

          editable={editable}

          multiline={multiline}

          accessibilityLabel={
            fieldLabel
          }

          accessibilityHint={
            fieldHint || undefined
          }

          accessibilityState={{

            ...accessibilityState,

            disabled: !editable,

          }}

          placeholderTextColor={
            rest.placeholderTextColor ??
            C.textSecondary
          }

          selectionColor={C.accent}

          onFocus={event => {

            setFocused(true);

            onFocus?.(event);

          }}

          onBlur={event => {

            setFocused(false);

            onBlur?.(event);

          }}

          style={[

            styles.input,

            multiline &&
              styles.multilineInput,

            style,

          ]}

        />

        {rightIcon && (

          <View style={styles.rightIcon}>

            {rightIcon}

          </View>

        )}

      </View>

      {/* MENSAJE DE ERROR */}

      {hasError ? (

        <Text

          accessibilityRole="alert"

          accessibilityLiveRegion="polite"

          style={styles.errorText}

        >

          {error}

        </Text>

      ) : helperText ? (

        <Text style={styles.helperText}>

          {helperText}

        </Text>

      ) : null}

    </View>

  );

}

// ==========================================
// ESTILOS
// ==========================================

const styles = StyleSheet.create({

  container: {

    width: '100%',

    gap: 8,

  },

  label: {

    fontFamily: F.bold,

    fontSize: 13,

    color: C.primary,

  },

  inputContainer: {

    minHeight: 52,

    flexDirection: 'row',

    alignItems: 'center',

    backgroundColor: C.white,

    borderWidth: 1,

    borderColor: C.border,

    borderRadius: 12,

    paddingHorizontal: 14,

    gap: 10,

  },

  input: {

    flex: 1,

    minWidth: 0,

    minHeight: 50,

    paddingVertical: 12,

    fontFamily: F.medium,

    fontSize: 13,

    color: C.primary,

  },

  focused: {

    borderColor: C.primary,

  },

  errorBorder: {

    borderColor: C.danger,

  },

  disabled: {

    backgroundColor: C.disabled,

    opacity: 0.7,

  },

  icon: {

    alignItems: 'center',

    justifyContent: 'center',

  },

  rightIcon: {

    alignItems: 'center',

    justifyContent: 'center',

  },

  multilineContainer: {

    minHeight: 110,

    alignItems: 'flex-start',

  },

  multilineInput: {

    minHeight: 110,

    textAlignVertical: 'top',

  },

  errorText: {

    fontFamily: F.medium,

    fontSize: 12,

    color: C.danger,

  },

  helperText: {

    fontFamily: F.medium,

    fontSize: 12,

    color: C.textSecondary,

  },

});
