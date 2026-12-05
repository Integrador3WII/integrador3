
import type { ReactNode } from 'react';

import {
  View,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import {
  DESIGN_COLORS as C,
  DESIGN_RADIUS as R,
} from '../../constants/designSystem';

type CardVariant =
  | 'default'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info';

interface AppCardProps {
  children: ReactNode;
  variant?: CardVariant;
  style?: StyleProp<ViewStyle>;
}

export default function AppCard({
  children,
  variant = 'default',
  style,
}: AppCardProps) {

  const backgrounds = {
    default: C.surface,
    success: C.successLight,
    warning: C.warningLight,
    danger: C.dangerLight,
    info: C.blue,
  };

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: backgrounds[variant],
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({

  card: {
    borderRadius: R.lg,
    borderWidth: 1,
    borderColor: C.border,
    padding: 18,
    gap: 14,
  },

});
