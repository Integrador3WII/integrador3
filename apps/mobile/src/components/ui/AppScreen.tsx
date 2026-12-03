
import type {
  ReactNode,
} from 'react';

import {
  View,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,

  type StyleProp,
  type ViewStyle,
} from 'react-native';

import {
  SafeAreaView,
  type Edge,
} from 'react-native-safe-area-context';

import {
  useResponsive,
} from '../../hooks/useResponsive';

import {
  DESIGN_COLORS as C,
} from '../../constants/designSystem';

// ==========================================
// PROPIEDADES
// ==========================================

interface Props {

  children: ReactNode;

  header?: ReactNode;

  footer?: ReactNode;

  scrollable?: boolean;

  keyboardAware?: boolean;

  padded?: boolean;

  edges?: Edge[];

  style?: StyleProp<ViewStyle>;

  contentStyle?: StyleProp<ViewStyle>;

}

// ==========================================
// CONTENEDOR UNIVERSAL
// ==========================================

export default function AppScreen({

  children,

  header,

  footer,

  scrollable = true,

  keyboardAware = false,

  padded = true,

  edges = [
    'top',
    'bottom',
    'left',
    'right',
  ],

  style,

  contentStyle,

}: Props) {

  const {
    screenPadding,
    maxContentWidth,
  } = useResponsive();

  const paddingHorizontal =
    padded ? screenPadding : 0;

  // ========================================
  // CONTENIDO PRINCIPAL
  // ========================================

  const content = scrollable ? (

    <ScrollView

      style={styles.scroll}

      contentContainerStyle={[
        styles.scrollContent,
        {
          paddingHorizontal,
        },
        contentStyle,
      ]}

      keyboardShouldPersistTaps="handled"

      keyboardDismissMode={
        Platform.OS === 'ios'
          ? 'interactive'
          : 'on-drag'
      }

      showsVerticalScrollIndicator={false}

    >

      {children}

    </ScrollView>

  ) : (

    <View
      style={[
        styles.staticContent,
        {
          paddingHorizontal,
        },
        contentStyle,
      ]}
    >

      {children}

    </View>

  );

  // ========================================
  // ESTRUCTURA DE LA PANTALLA
  // ========================================

  return (

    <SafeAreaView

      edges={edges}

      style={[
        styles.safeArea,
        style,
      ]}

    >

      <KeyboardAvoidingView

        style={styles.keyboardContainer}

        enabled={keyboardAware}

        behavior={
          Platform.OS === 'ios'
            ? 'padding'
            : Platform.OS === 'android'
              ? 'height'
              : undefined
        }

      >

        <View

          style={[
            styles.container,
            {
              maxWidth: maxContentWidth,
            },
          ]}

        >

          {/* ENCABEZADO FIJO */}

          {header && (

            <View style={styles.header}>

              {header}

            </View>

          )}

          {/* CONTENIDO */}

          {content}

          {/* PIE DE PANTALLA FIJO */}

          {footer && (

            <View style={styles.footer}>

              {footer}

            </View>

          )}

        </View>

      </KeyboardAvoidingView>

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

  keyboardContainer: {

    flex: 1,

  },

  container: {

    flex: 1,

    width: '100%',

    alignSelf: 'center',

  },

  header: {

    flexShrink: 0,

  },

  scroll: {

    flex: 1,

  },

  scrollContent: {

    flexGrow: 1,

    paddingTop: 16,

    paddingBottom: 24,

  },

  staticContent: {

    flex: 1,

  },

  footer: {

    flexShrink: 0,

    backgroundColor: C.surface,

    borderTopWidth: 1,

    borderTopColor: C.border,

  },

});
