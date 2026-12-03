
import { Stack } from 'expo-router';
import { NotificationProvider } from '../src/context/NotificationContext';

import { StatusBar } from 'expo-status-bar';

import {
  View,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';

import {
  useFonts,
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
} from '@expo-google-fonts/manrope';

import {
  AuthProvider,
} from '../src/context/AuthContext';

import {
  TaskProvider,
} from '../src/context/TaskContext';

import {
  COLORS,
} from '../src/constants/theme';

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });

  if (!fontsLoaded && !fontError) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator
          size="large"
          color={COLORS.primary}
        />
      </View>
    );
  }

  return (
    <AuthProvider>
      <TaskProvider>
        <NotificationProvider>

        <StatusBar style="dark" />

        <Stack
          screenOptions={{
            headerShown: false,
            animation: 'fade',
            contentStyle: {
              backgroundColor:
                COLORS.background,
            },
          }}
        />
        </NotificationProvider>

      </TaskProvider>
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8F5EE',
  },
});
