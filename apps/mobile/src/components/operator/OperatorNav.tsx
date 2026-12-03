
import {
  View,
  Text,
  Pressable,
  StyleSheet,
} from 'react-native';

import {
  House,
  ClipboardList,
  ScanQrCode,
} from 'lucide-react-native';

import {
  useResponsive,
} from '../../hooks/useResponsive';

import {
  DESIGN_COLORS as C,
  DESIGN_FONTS as F,
} from '../../constants/designSystem';

import {
  ACCESSIBILITY,
} from '../../constants/accessibility';

// ==========================================
// TIPOS DE NAVEGACIÓN
// ==========================================

export type OperatorTab =
  | 'home'
  | 'tasks'
  | 'qr';

interface Props {

  active: OperatorTab;

  onChange: (tab: OperatorTab) => void;

}

// ==========================================
// PESTAÑAS
// ==========================================

const TABS = [

  {
    id: 'home',
    label: 'Inicio',
    icon: House,
    hint: 'Abre el resumen de producción',
  },

  {
    id: 'tasks',
    label: 'Mis tareas',
    icon: ClipboardList,
    hint: 'Muestra los pedidos asignados',
  },

  {
    id: 'qr',
    label: 'Escanear QR',
    icon: ScanQrCode,
    hint: 'Permite localizar un pedido',
  },

] as const;

// ==========================================
// NAVEGACIÓN DEL OPERADOR
// ==========================================

export default function OperatorNav({

  active,

  onChange,

}: Props) {

  const {
    width,
    fontScale,
    screenPadding,
  } = useResponsive();

  const verticalLayout =
    width < 480 ||
    fontScale >= 1.3;

  return (

    <View

      accessibilityRole="tablist"

      style={[
        styles.container,
        {
          paddingHorizontal: screenPadding,
        },
      ]}

    >

      {TABS.map(tab => {

        const selected =
          active === tab.id;

        const Icon = tab.icon;

        const color = selected
          ? C.white
          : C.primary;

        return (

          <Pressable

            key={tab.id}

            accessibilityRole="tab"

            accessibilityLabel={tab.label}

            accessibilityHint={tab.hint}

            accessibilityState={{
              selected,
            }}

            onPress={() => {

              if (!selected) {

                onChange(tab.id);

              }

            }}

            style={({ pressed }) => [

              styles.tab,

              verticalLayout
                ? styles.vertical
                : styles.horizontal,

              selected &&
                styles.selected,

              pressed &&
                styles.pressed,

            ]}

          >

            <Icon

              size={20}

              color={color}

            />

            <Text

              style={[
                styles.label,
                { color },
              ]}

            >

              {tab.label}

            </Text>

          </Pressable>

        );

      })}

    </View>

  );

}

// ==========================================
// ESTILOS
// ==========================================

const styles = StyleSheet.create({

  container: {

    flexDirection: 'row',

    backgroundColor: C.surface,

    paddingVertical: 10,

    gap: 6,

    borderBottomWidth: 1,

    borderBottomColor: C.border,

  },

  tab: {

    flex: 1,

    minWidth: 0,

    minHeight: ACCESSIBILITY.minTouchTarget,

    paddingHorizontal: 5,

    paddingVertical: 10,

    alignItems: 'center',

    justifyContent: 'center',

    borderRadius: 12,

    gap: 5,

  },

  vertical: {

    flexDirection: 'column',

  },

  horizontal: {

    flexDirection: 'row',

  },

  selected: {

    backgroundColor: C.primary,

  },

  label: {

    fontFamily: F.bold,

    fontSize: 11,

    textAlign: 'center',

    flexShrink: 1,

  },

  pressed: {

    opacity: 0.75,

  },

});
