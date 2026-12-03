
import {
  View,
  Text,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import {
  AlertCircle,
  RefreshCw,
} from 'lucide-react-native';

import AppButton from './AppButton';

import {
  DESIGN_COLORS as C,
  DESIGN_FONTS as F,
  DESIGN_RADIUS as R,
} from '../../constants/designSystem';

interface ErrorStateProps {
  title?: string;
  description?: string;
  retryLabel?: string;
  onRetry?: () => void;
  retrying?: boolean;
  secondaryLabel?: string;
  onSecondaryAction?: () => void;
  style?: StyleProp<ViewStyle>;
}

export default function ErrorState({
  title = 'No se pudieron cargar los datos',
  description = 'Inténtalo nuevamente.',
  retryLabel = 'Reintentar',
  onRetry,
  retrying = false,
  secondaryLabel,
  onSecondaryAction,
  style,
}: ErrorStateProps) {

  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.container, style]}
    >

      <View style={styles.iconContainer}>

        <AlertCircle
          size={36}
          color={C.danger}
          strokeWidth={1.7}
        />

      </View>

      <Text style={styles.title}>
        {title}
      </Text>

      {!!description && (
        <Text style={styles.description}>
          {description}
        </Text>
      )}

      {!!onRetry && (
        <AppButton
          title={retryLabel}
          onPress={onRetry}
          loading={retrying}
          icon={
            <RefreshCw
              size={19}
              color={C.white}
            />
          }
          style={styles.button}
        />
      )}

      {!!secondaryLabel &&
        !!onSecondaryAction && (
          <AppButton
            title={secondaryLabel}
            onPress={onSecondaryAction}
            variant="secondary"
            disabled={retrying}
            style={styles.button}
          />
        )}

    </View>
  );
}

const styles = StyleSheet.create({

  container: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: R.xl,
    padding: 25,
    alignItems: 'center',
    gap: 15,
  },

  iconContainer: {
    width: 75,
    height: 75,
    borderRadius: R.xl,
    backgroundColor: C.dangerLight,
    alignItems: 'center',
    justifyContent: 'center',
  },

  title: {
    fontFamily: F.extraBold,
    fontSize: 18,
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
  },

});
