
import {
  View,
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

interface LoadingStateProps {
  title?: string;
  description?: string;
  fullScreen?: boolean;
  style?: StyleProp<ViewStyle>;
}

export default function LoadingState({
  title = 'Cargando información',
  description = 'Recuperando tus datos...',
  fullScreen = false,
  style,
}: LoadingStateProps) {

  return (
    <View
      accessibilityLiveRegion="polite"
      accessibilityState={{ busy: true }}
      style={[
        styles.container,
        fullScreen && styles.fullScreen,
        style,
      ]}
    >

      <ActivityIndicator
        size="large"
        color={C.primary}
      />

      <Text style={styles.title}>
        {title}
      </Text>

      {!!description && (
        <Text style={styles.description}>
          {description}
        </Text>
      )}

    </View>
  );
}

const styles = StyleSheet.create({

  container: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 15,
    minHeight: 180,
  },

  fullScreen: {
    flex: 1,
    backgroundColor: C.background,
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

});
