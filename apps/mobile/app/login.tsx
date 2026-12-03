
import { useState } from 'react';

import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Image,
  useWindowDimensions,
} from 'react-native';

import {
  SafeAreaView,
} from 'react-native-safe-area-context';

import { Redirect } from 'expo-router';

import {
  Eye,
  EyeOff,
  ArrowRight,
  FlaskConical,
} from 'lucide-react-native';

import { LinearGradient } from 'expo-linear-gradient';

import { useAuth } from '../src/context/AuthContext';

import {
  DEMO_CREDENTIALS,
} from '../src/services/auth.service';

import TextilLogo, {
  TextileMark,
} from '../src/components/TextilLogo';

import {
  LOGIN_COLORS as C,
  LOGIN_FONTS as F,
} from '../src/constants/loginTheme';

export default function LoginScreen() {
  const { height } = useWindowDimensions();

  const {
    login,
    isAuthenticated,
    isLoading,
  } = useAuth();

  const [email, setEmail] = useState(
    DEMO_CREDENTIALS.email
  );

  const [password, setPassword] = useState(
    DEMO_CREDENTIALS.password
  );

  const [showPassword, setShowPassword] =
    useState(false);

  const [submitting, setSubmitting] =
    useState(false);

  const [error, setError] = useState('');

  const [focused, setFocused] = useState<
    'email' | 'password' | null
  >(null);

  async function handleLogin() {
    if (submitting) return;

    setError('');

    if (!email.trim() || !password) {
      setError('Completa todos los campos.');
      return;
    }

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        email.trim()
      )
    ) {
      setError('Ingresa un correo válido.');
      return;
    }

    setSubmitting(true);

    try {
      const result = await login({
        email: email.trim(),
        password,
      });

      if (!result.success) {
        setError(
          result.message ||
          'No se pudo iniciar sesión.'
        );
      }
    } catch {
      setError(
        'Ocurrió un error. Intenta nuevamente.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (isLoading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator
          size="large"
          color={C.primary}
        />
      </View>
    );
  }

  if (isAuthenticated) {
    return <Redirect href="/home" />;
  }

  return (
    <SafeAreaView style={styles.safeArea}>

      <KeyboardAvoidingView
        style={styles.keyboard}
        behavior={
          Platform.OS === 'ios'
            ? 'padding'
            : undefined
        }
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View
            style={[
              styles.screen,
              {
                minHeight: Math.max(
                  760,
                  height - 48
                ),
              },
            ]}
          >

            {/* TEXTURA TEXTIL */}

            <View
            style={styles.textureContainer}
            pointerEvents="none"
            >
            <Image
                source={require(
                '../assets/images/textile-background.png'
                )}
                style={styles.texture}
                resizeMode="cover"
            />

            <LinearGradient
                colors={[
                'rgba(248,245,238,0)',
                C.background,
                ]}
                locations={[0.15, 1]}
                style={StyleSheet.absoluteFill}
            />

            <LinearGradient
                colors={[
                C.background,
                'rgba(248,245,238,0)',
                'rgba(248,245,238,0)',
                C.background,
                ]}
                locations={[0, 0.35, 0.75, 1]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={StyleSheet.absoluteFill}
            />
            </View>

            {/* LOGOTIPO */}

            <View style={styles.brand}>
              <TextilLogo />
            </View>

            {/* BIENVENIDA */}

            <View style={styles.introduction}>
              <Text style={styles.welcome}>
                Bienvenido
              </Text>

              <Text style={styles.subtitle}>
                Tu espacio de producción
              </Text>
            </View>

            {/* MODO DE PRUEBA */}

            <View style={styles.demoSection}>
              <View style={styles.demoBadge}>
                <FlaskConical
                  size={20}
                  color={C.primary}
                  strokeWidth={1.8}
                />

                <Text style={styles.demoText}>
                  Modo de prueba
                </Text>
              </View>

              <Text style={styles.description}>
                Sesión local, sin autenticación
                de servidor.
              </Text>
            </View>

            {/* FORMULARIO */}

            <View style={styles.card}>

              {/* CORREO */}

              <View style={styles.field}>
                <Text style={styles.label}>
                  Correo del operador
                </Text>

                <View
                  style={[
                    styles.inputContainer,
                    focused === 'email' &&
                      styles.inputFocused,
                  ]}
                >
                  <TextInput
                    style={styles.input}
                    value={email}
                    onChangeText={(value) => {
                      setEmail(value);
                      setError('');
                    }}
                    onFocus={() =>
                      setFocused('email')
                    }
                    onBlur={() =>
                      setFocused(null)
                    }
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    placeholder="Correo electrónico"
                    placeholderTextColor={
                      C.textSecondary
                    }
                    editable={!submitting}
                    accessibilityLabel={
                      'Correo del operador'
                    }
                  />
                </View>
              </View>

              {/* CONTRASEÑA */}

              <View style={styles.field}>
                <Text style={styles.label}>
                  Contraseña
                </Text>

                <View
                  style={[
                    styles.inputContainer,
                    focused === 'password' &&
                      styles.inputFocused,
                  ]}
                >
                  <TextInput
                    style={styles.input}
                    value={password}
                    onChangeText={(value) => {
                      setPassword(value);
                      setError('');
                    }}
                    onFocus={() =>
                      setFocused('password')
                    }
                    onBlur={() =>
                      setFocused(null)
                    }
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder="Contraseña"
                    placeholderTextColor={
                      C.textSecondary
                    }
                    editable={!submitting}
                    returnKeyType="go"
                    onSubmitEditing={handleLogin}
                    accessibilityLabel="Contraseña"
                  />

                  <Pressable
                    onPress={() =>
                      setShowPassword(
                        (previous) => !previous
                      )
                    }
                    style={styles.eyeButton}
                    accessibilityRole="button"
                    accessibilityLabel={
                      showPassword
                        ? 'Ocultar contraseña'
                        : 'Mostrar contraseña'
                    }
                  >
                    {showPassword ? (
                      <EyeOff
                        size={24}
                        color={C.primary}
                        strokeWidth={1.8}
                      />
                    ) : (
                      <Eye
                        size={24}
                        color={C.primary}
                        strokeWidth={1.8}
                      />
                    )}
                  </Pressable>
                </View>
              </View>

              {/* ERRORES */}

              {error ? (
                <View style={styles.errorBox}>
                  <Text
                    style={styles.errorText}
                    accessibilityLiveRegion="polite"
                  >
                    {error}
                  </Text>
                </View>
              ) : null}

              {/* BOTÓN DE ACCESO */}

              <Pressable
                onPress={handleLogin}
                disabled={submitting}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.loginButton,
                  pressed && styles.buttonPressed,
                  submitting &&
                    styles.buttonDisabled,
                ]}
              >
                {submitting ? (
                  <ActivityIndicator
                    size="small"
                    color={C.white}
                  />
                ) : (
                  <>
                    <Text style={styles.buttonText}>
                      Iniciar sesión de prueba
                    </Text>

                    <ArrowRight
                      size={25}
                      color={C.white}
                      strokeWidth={2}
                    />
                  </>
                )}
              </Pressable>
            </View>

            {/* PIE DE PANTALLA */}

            <View style={styles.footer}>
              <TextileMark
                size={27}
                boxed={false}
              />

              <Text style={styles.footerText}>
                Gestión de producción textil
              </Text>
            </View>

          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: C.background,
  },

  keyboard: {
    flex: 1,
  },

  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.background,
  },

 scroll: {
  flexGrow: 1,
  alignItems: 'center',
  justifyContent: 'center',
},

  screen: {
  width: '100%',
  maxWidth: 480,
  backgroundColor: C.background,
  paddingHorizontal: 15,
  paddingTop: 78,
  paddingBottom: 40,
  overflow: 'visible',
  justifyContent: 'center',
},

 textureContainer: {
  position: 'absolute',
  top: 0,
  right: 0,
  width: '100%',
  height: 340,
  overflow: 'visible',
},

texture: {
  width: '100%',
  height: '100%',
  opacity: 0.85,
},
  brand: {
    paddingHorizontal: 12,
    marginBottom: 48,
  },

  introduction: {
    paddingHorizontal: 12,
    marginBottom: 28,
  },

  welcome: {
    fontFamily: F.extraBold,
    fontSize: 44,
    lineHeight: 53,
    letterSpacing: -1.8,
    color: C.text,
  },

  subtitle: {
    fontFamily: F.medium,
    fontSize: 23,
    lineHeight: 31,
    letterSpacing: -0.7,
    color: C.text,
  },

  demoSection: {
    paddingHorizontal: 12,
    marginBottom: 36,
  },

  demoBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: C.badge,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 11,
  },

  demoText: {
    fontFamily: F.extraBold,
    fontSize: 17,
    color: C.text,
  },

  description: {
    fontFamily: F.medium,
    fontSize: 14,
    lineHeight: 21,
    color: C.textSecondary,
    marginTop: 9,
  },

  card: {
    backgroundColor: C.surface,
    borderRadius: 22,
    paddingHorizontal: 13,
    paddingTop: 25,
    paddingBottom: 28,

    borderWidth: 1,
    borderColor: 'rgba(12, 80, 86, 0.04)',

    boxShadow: '0px 0px 24px 2px rgba(57, 75, 60, 0.15), 0px 8px 16px rgba(57, 75, 60, 0.08)',
  },

  field: {
    paddingHorizontal: 9,
    marginBottom: 25,
  },

  label: {
    fontFamily: F.extraBold,
    fontSize: 17,
    color: C.text,
    marginBottom: 10,
  },

  inputContainer: {
    minHeight: 50,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 12,
    backgroundColor: C.input,
    flexDirection: 'row',
    alignItems: 'center',
  },

  inputFocused: {
    borderColor: C.primary,
  },

  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 50,
    paddingHorizontal: 15,
    fontFamily: F.medium,
    fontSize: 16,
    color: C.text,
  },

  eyeButton: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },

  loginButton: {
    backgroundColor: C.primary,
    borderRadius: 16,
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 17,
    marginTop: 12,
    gap: 12,
  },

  buttonText: {
    flexShrink: 1,
    fontFamily: F.extraBold,
    fontSize: 18,
    color: C.white,
    textAlign: 'center',
  },

  buttonPressed: {
    backgroundColor: C.primaryDark,
  },

  buttonDisabled: {
    opacity: 0.7,
  },

  errorBox: {
    backgroundColor: C.errorBackground,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
  },

  errorText: {
    fontFamily: F.medium,
    fontSize: 13,
    color: C.error,
  },

  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    marginTop: 44,
    paddingBottom: 12,
  },

  footerText: {
    fontFamily: F.medium,
    fontSize: 14,
    color: C.text,
    flexShrink: 1,
  },
});
