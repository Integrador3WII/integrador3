
import type { ReactNode } from 'react';

import {
  View,
  Text,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { ClipboardList } from 'lucide-react-native';

import AppButton from './AppButton';

import {
  DESIGN_COLORS as C,
  DESIGN_FONTS as F,
  DESIGN_RADIUS as R,
} from '../../constants/designSystem';

interface EmptyStateProps {
  title?: string;
  description?: string;
  icon?: ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}

export default function EmptyState({
  title = 'Sin registros disponibles',
  description = 'No existen resultados para mostrar.',
  icon,
  actionLabel,
  onAction,
  style,
}: EmptyStateProps) {

  return (
    <View style={[styles.container, style]}>

      <View style={styles.iconContainer}>

        {icon || (
          <ClipboardList
            size={35}
            color={C.primary}
            strokeWidth={1.6}
          />
        )}

      </View>

      <Text style={styles.title}>
        {title}
      </Text>

      {!!description && (
        <Text style={styles.description}>
          {description}
        </Text>
      )}

      {!!actionLabel && !!onAction && (
        <AppButton
          title={actionLabel}
          onPress={onAction}
          variant="secondary"
          style={styles.button}
        />
      )}

    </View>
  );
}

const styles = StyleSheet.create({

  container: {
    backgroundColor: C.surface,
    borderRadius: R.xl,
    borderWidth: 1,
    borderColor: C.border,
    padding: 25,
    alignItems: 'center',
    gap: 14,
  },

  iconContainer: {
    width: 75,
    height: 75,
    borderRadius: R.xl,
    backgroundColor: C.neutral,
    alignItems: 'center',
    justifyContent: 'center',
  },

  title: {
    fontFamily: F.extraBold,
    fontSize: 17,
    color: C.primary,
    textAlign: 'center',
  },

  description: {
    fontFamily: F.medium,
    fontSize: 13,
    lineHeight: 21,
    color: C.textSecondary,
    textAlign: 'center',
  },

  button: {
    alignSelf: 'stretch',
    marginTop: 5,
  },

});
