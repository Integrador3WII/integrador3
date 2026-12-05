
import { useState, useRef } from 'react';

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

// ==========================================
// TEXTILFLOW - AUTENTICACIÓN Y REGISTRO
// ==========================================

export default function LoginScreen() {

  const { height } = useWindowDimensions();

  // ========================================
  // CONTEXTO DE AUTENTICACIÓN
  // ========================================

  const {
    login,
    register,
    isAuthenticated,
    isLoading,
  } = useAuth();

  // ========================================
  // ESTADOS DEL FORMULARIO
  // ========================================

  const [registerMode, setRegisterMode] =
    useState(false);

  const [fullName, setFullName] =
    useState('');

  const [email, setEmail] =
    useState('');

  const [password, setPassword] =
    useState('');

  const [confirmPassword, setConfirmPassword] =
    useState('');

  const [showPassword, setShowPassword] =
    useState(false);

  const [submitting, setSubmitting] =
    useState(false);

  const submittingRef = useRef(false);

  const [error, setError] =
    useState('');

  const [successMessage, setSuccessMessage] =
    useState('');

  const [focused, setFocused] = useState<
    | 'fullName'
    | 'email'
    | 'password'
    | 'confirmPassword'
    | null
  >(null);

  // ========================================
  // LIMPIAR MENSAJES
  // ========================================

  function clearMessages() {

    setError('');
    setSuccessMessage('');

  }

  // ========================================
  // CAMBIAR ENTRE LOGIN Y REGISTRO
  // ========================================

  function changeMode() {

    if (submittingRef.current) return;

    setRegisterMode(
      (previous) => !previous
    );

    setFullName('');
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setFocused(null);

    clearMessages();

  }

  // ========================================
  // UTILIZAR CUENTA DEMOSTRACIÓN
  // ========================================

  function useDemoCredentials() {

    if (submittingRef.current) return;

    setRegisterMode(false);

    setEmail(DEMO_CREDENTIALS.email);

    setPassword(DEMO_CREDENTIALS.password);

    setFullName('');
    setConfirmPassword('');
    setShowPassword(false);

    clearMessages();

  }

  // ========================================
  // INICIAR SESIÓN O REGISTRAR CUENTA
  // ========================================

  async function handleLogin() {

    if (submittingRef.current) return;

    clearMessages();

    const cleanEmail = email
      .trim()
      .toLowerCase();

    const cleanName = fullName
      .trim()
      .replace(/\s+/g, ' ');

    // VALIDAR CAMPOS OBLIGATORIOS

    if (!cleanEmail || !password) {

      setError(
        'Completa todos los campos.'
      );

      return;

    }

    // VALIDAR CORREO

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        cleanEmail
      ) ||
      cleanEmail.length > 254
    ) {

      setError(
        'Ingresa un correo válido.'
      );

      return;

    }

    // VALIDACIONES DEL REGISTRO

    if (registerMode) {

      if (!cleanName || !confirmPassword) {

        setError(
          'Completa todos los campos.'
        );

        return;

      }

      if (
        cleanName.length < 3 ||
        cleanName.length > 100
      ) {

        setError(
          'Ingresa un nombre completo válido.'
        );

        return;

      }

      if (
        password.length < 8 ||
        password.length > 128
      ) {

        setError(
          'La contraseña debe tener entre 8 y 128 caracteres.'
        );

        return;

      }

      if (password !== confirmPassword) {

        setError(
          'Las contraseñas no coinciden.'
        );

        return;

      }

    }

    // BLOQUEAR OPERACIONES SIMULTÁNEAS

    submittingRef.current = true;

    setSubmitting(true);

    try {

      // ====================================
      // REGISTRAR NUEVA CUENTA
      // ====================================

      if (registerMode) {

        const result = await register({
          fullName: cleanName,
          email: cleanEmail,
          password,
          confirmPassword,
        });

        if (!result.success) {

          setError(
            result.message ||
            'No se pudo crear la cuenta.'
          );

          return;

        }

        // REGISTRO EXITOSO

        setRegisterMode(false);

        setEmail(cleanEmail);

        setFullName('');
        setPassword('');
        setConfirmPassword('');
        setShowPassword(false);
        setFocused(null);

        setSuccessMessage(
          result.message || 'Solicitud guardada localmente. Pendiente de autorización administrativa.'
        );

      } else {

        // ==================================
        // INICIAR SESIÓN
        // ==================================

        const result = await login({
          email: cleanEmail,
          password,
        });

        if (!result.success) {

          setError(
            result.message ||
            'No se pudo iniciar sesión.'
          );

        }

      }

    } catch {

      setError(
        'Ocurrió un error. Intenta nuevamente.'
      );

    } finally {

      submittingRef.current = false;

      setSubmitting(false);

    }

  }

  // ========================================
  // CARGANDO SESIÓN
  // ========================================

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

  // ========================================
  // SESIÓN AUTENTICADA
  // ========================================

  if (isAuthenticated) {

    return <Redirect href="/home" />;

  }

  // ========================================
  // INTERFAZ PRINCIPAL
  // ========================================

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
                  registerMode ? 960 : 760,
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
                locations={[
                  0,
                  0.35,
                  0.75,
                  1,
                ]}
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

                {registerMode
                  ? 'Solicitar registro'
                  : 'Bienvenido'}

              </Text>

              <Text style={styles.subtitle}>

                Tu espacio de producción

              </Text>

            </View>

            {/* MODO DE DEMOSTRACIÓN */}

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

                {registerMode
                  ? 'Solicita tu registro como operador. El acceso requiere autorización administrativa. En esta demostración la solicitud se guarda únicamente en tu dispositivo.'
                  : 'Accede a tu espacio de producción y explora las funcionalidades de la aplicación.'}

              </Text>

            </View>

            {/* FORMULARIO */}

            <View style={styles.card}>

              {/* NOMBRE COMPLETO */}

              {registerMode && (

                <View style={styles.field}>

                  <Text style={styles.label}>

                    Nombre completo

                  </Text>

                  <View
                    style={[
                      styles.inputContainer,
                      focused === 'fullName' &&
                        styles.inputFocused,
                    ]}
                  >

                    <TextInput
                      style={styles.input}
                      value={fullName}
                      onChangeText={(value) => {

                        setFullName(value);

                        clearMessages();

                      }}
                      onFocus={() =>
                        setFocused('fullName')
                      }
                      onBlur={() =>
                        setFocused(null)
                      }
                      placeholder="Tu nombre completo"
                      placeholderTextColor={
                        C.textSecondary
                      }
                      autoCapitalize="words"
                      autoComplete="name"
                      autoCorrect={false}
                      editable={!submitting}
                      maxLength={100}
                      accessibilityLabel="Nombre completo"
                    />

                  </View>

                </View>

              )}

              {/* CORREO ELECTRÓNICO */}

              <View style={styles.field}>

                <Text style={styles.label}>

                  {registerMode
                    ? 'Correo electrónico'
                    : 'Correo del operador'}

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

                      clearMessages();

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
                    maxLength={254}
                    accessibilityLabel="Correo electrónico"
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

                      clearMessages();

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
                    autoComplete={
                      registerMode
                        ? 'new-password'
                        : 'current-password'
                    }
                    placeholder="Contraseña"
                    placeholderTextColor={
                      C.textSecondary
                    }
                    editable={!submitting}
                    maxLength={128}
                    returnKeyType={
                      registerMode
                        ? 'next'
                        : 'go'
                    }
                    onSubmitEditing={
                      registerMode
                        ? undefined
                        : handleLogin
                    }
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

                {registerMode && (

                  <Text style={styles.passwordHint}>

                    Utiliza al menos 8 caracteres.

                  </Text>

                )}

              </View>

              {/* CONFIRMAR CONTRASEÑA */}

              {registerMode && (

                <View style={styles.field}>

                  <Text style={styles.label}>

                    Confirmar contraseña

                  </Text>

                  <View
                    style={[
                      styles.inputContainer,
                      focused === 'confirmPassword' &&
                        styles.inputFocused,
                    ]}
                  >

                    <TextInput
                      style={styles.input}
                      value={confirmPassword}
                      onChangeText={(value) => {

                        setConfirmPassword(value);

                        clearMessages();

                      }}
                      onFocus={() =>
                        setFocused('confirmPassword')
                      }
                      onBlur={() =>
                        setFocused(null)
                      }
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="new-password"
                      placeholder="Repite tu contraseña"
                      placeholderTextColor={
                        C.textSecondary
                      }
                      editable={!submitting}
                      maxLength={128}
                      returnKeyType="go"
                      onSubmitEditing={handleLogin}
                      accessibilityLabel="Confirmar contraseña"
                    />

                  </View>

                </View>

              )}

              {/* MENSAJES DE ERROR */}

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

              {/* MENSAJES DE ÉXITO */}

              {successMessage ? (

                <View style={styles.successBox}>

                  <Text
                    style={styles.successText}
                    accessibilityLiveRegion="polite"
                  >

                    {successMessage}

                  </Text>

                </View>

              ) : null}

              {/* BOTÓN PRINCIPAL */}

              <Pressable
                onPress={handleLogin}
                disabled={submitting}
                accessibilityRole="button"
                accessibilityState={{
                  disabled: submitting,
                  busy: submitting,
                }}
                style={({ pressed }) => [
                  styles.loginButton,
                  pressed &&
                    styles.buttonPressed,
                  submitting &&
                    styles.buttonDisabled,
                ]}
              >

                {submitting ? (

                  <>

                    <ActivityIndicator
                      size="small"
                      color={C.white}
                    />

                    <Text style={styles.buttonText}>

                      {registerMode
                        ? 'Guardando solicitud...'
                        : 'Iniciando sesión...'}

                    </Text>

                  </>

                ) : (

                  <>

                    <Text style={styles.buttonText}>

                      {registerMode
                        ? 'Solicitar acceso'
                        : 'Iniciar sesión'}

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

            {/* ACCIONES DE CUENTA */}

            <View style={styles.accountActions}>

              <Text style={styles.accountQuestion}>

                {registerMode
                  ? '¿Ya tienes una cuenta?'
                  : '¿Todavía no tienes una cuenta?'}

              </Text>

              <Pressable
                onPress={changeMode}
                disabled={submitting}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.secondaryButton,
                  pressed &&
                    styles.secondaryPressed,
                  submitting &&
                    styles.buttonDisabled,
                ]}
              >

                <Text
                  style={styles.secondaryButtonText}
                >

                  {registerMode
                    ? 'Iniciar sesión'
                    : 'Solicitar registro'}

                </Text>

              </Pressable>

              {/* ACCESO DEMOSTRACIÓN */}

              {!registerMode && (

                <Pressable
                  onPress={useDemoCredentials}
                  disabled={submitting}
                  accessibilityRole="button"
                  style={styles.demoAccess}
                >

                  <FlaskConical
                    size={18}
                    color={C.primary}
                    strokeWidth={1.8}
                  />

                  <Text
                    style={styles.demoAccessText}
                  >

                    Utilizar cuenta de demostración

                  </Text>

                </Pressable>

              )}

              {/* INFORMACIÓN DEL MODO LOCAL */}

              <Text style={styles.localNotice}>

                Versión de demostración.
                Los datos se guardan únicamente
                en este dispositivo. Utiliza una
                contraseña exclusiva para esta prueba.

              </Text>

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

// ==========================================
// ESTILOS
// ==========================================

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

  // ========================================
  // FONDO TEXTIL
  // ========================================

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

  // ========================================
  // LOGOTIPO Y BIENVENIDA
  // ========================================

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

  // ========================================
  // MODO DE PRUEBA
  // ========================================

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

  // ========================================
  // TARJETA DEL FORMULARIO
  // ========================================

  card: {
    backgroundColor: C.surface,
    borderRadius: 22,
    paddingHorizontal: 13,
    paddingTop: 25,
    paddingBottom: 28,
    borderWidth: 1,
    borderColor: 'rgba(12, 80, 86, 0.04)',
    boxShadow:
      '0px 0px 24px 2px rgba(57, 75, 60, 0.15), 0px 8px 16px rgba(57, 75, 60, 0.08)',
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

  passwordHint: {
    fontFamily: F.medium,
    fontSize: 12,
    lineHeight: 18,
    color: C.textSecondary,
    marginTop: 8,
    paddingHorizontal: 2,
  },

  // ========================================
  // BOTÓN PRINCIPAL
  // ========================================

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

  // ========================================
  // MENSAJES DE ERROR
  // ========================================

  errorBox: {
    backgroundColor: C.errorBackground,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
  },

  errorText: {
    fontFamily: F.medium,
    fontSize: 13,
    lineHeight: 19,
    color: C.error,
  },

  // ========================================
  // MENSAJES DE ÉXITO
  // ========================================

  successBox: {
    backgroundColor: '#D8E8CE',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#80A58F',
  },

  successText: {
    fontFamily: F.medium,
    fontSize: 14,
    lineHeight: 21,
    color: '#1D4352',
  },

  // ========================================
  // ACCIONES DE CUENTA
  // ========================================

  accountActions: {
    marginTop: 24,
    paddingHorizontal: 12,
    gap: 12,
  },

  accountQuestion: {
    fontFamily: F.medium,
    fontSize: 14,
    color: C.textSecondary,
    textAlign: 'center',
  },

  secondaryButton: {
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.primary,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: C.surface,
    paddingHorizontal: 16,
  },

  secondaryButtonText: {
    fontFamily: F.extraBold,
    fontSize: 16,
    color: C.primary,
    textAlign: 'center',
  },

  secondaryPressed: {
    backgroundColor: C.badge,
  },

  // ========================================
  // ACCESO DEMOSTRACIÓN
  // ========================================

  demoAccess: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 10,
  },

  demoAccessText: {
    fontFamily: F.medium,
    fontSize: 13,
    color: C.primary,
    flexShrink: 1,
    textAlign: 'center',
  },

  localNotice: {
    fontFamily: F.medium,
    fontSize: 12,
    lineHeight: 18,
    color: C.textSecondary,
    textAlign: 'center',
    paddingHorizontal: 8,
    marginTop: 4,
  },

  // ========================================
  // PIE DE PANTALLA
  // ========================================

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
