import {
  openActiveSession,
  restoreActiveSession,
  closeActiveSession,
} from '../services/active-session.service';

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';

import { isApiMode } from '../config/api.config';

import AsyncStorage from
  '@react-native-async-storage/async-storage';

import {
  loginOperator,
  DEMO_CREDENTIALS,
} from '../services/auth.service';

import {
  loginLocalOperator,
  registerLocalOperator,
} from '../services/local-account.service';

import type {
  Operator,
  LoginCredentials,
  RegisterCredentials,
  AuthResult,
} from '../types/auth';

// ==========================================
// CONFIGURACIÓN
// ==========================================

const SESSION_KEY =
  '@textilflow/demo-session';

const DEMO_OPERATOR_ID =
  'operator-demo-001';

// ==========================================
// VALIDAR SESIÓN DE DEMOSTRACIÓN
// ==========================================

function isAllowedDemoOperator(
  operator: Operator | null | undefined
): boolean {

  return Boolean(
    operator &&
    operator.id === DEMO_OPERATOR_ID &&
    operator.email === DEMO_CREDENTIALS.email &&
    operator.role === 'operator' &&
    operator.isActive === true
  );
}

// ==========================================
// TIPOS DEL CONTEXTO
// ==========================================

interface AuthContextType {

  operator: Operator | null;

  isLoading: boolean;

  isAuthenticated: boolean;

  login: (
    credentials: LoginCredentials
  ) => Promise<AuthResult>;

  register: (
    credentials: RegisterCredentials
  ) => Promise<AuthResult>;

  logout: () => Promise<void>;
}

// ==========================================
// CONTEXTO
// ==========================================

const AuthContext =
  createContext<AuthContextType | undefined>(
    undefined
  );

// ==========================================
// PROVEEDOR
// ==========================================

export function AuthProvider({
  children,
}: {
  children: ReactNode;
}) {

  const [operator, setOperator] =
    useState<Operator | null>(null);

  const [isLoading, setIsLoading] =
    useState(true);

  // ========================================
  // RESTAURAR SESIÓN
  // ========================================

  useEffect(() => {

    async function restoreSession() {

      if (isApiMode) {
        try {
          const result = await restoreActiveSession();

          setOperator(
            result.success ? result.operator : null
          );
        } catch {
          setOperator(null);
        } finally {
          setIsLoading(false);
        }

        return;
      }

      try {

        const session =
          await AsyncStorage.getItem(
            SESSION_KEY
          );

        if (session) {

          const savedOperator: Operator =
            JSON.parse(session);

          // Solo se restaura la cuenta demo.
          // Las cuentas locales antiguas quedan
          // bloqueadas.

          if (
            isAllowedDemoOperator(savedOperator)
          ) {

            setOperator(savedOperator);

          } else {

            await AsyncStorage.removeItem(
              SESSION_KEY
            );

            setOperator(null);
          }
        }

      } catch (error) {

        console.error(
          'Error restaurando sesión:',
          error
        );

        setOperator(null);

      } finally {

        setIsLoading(false);
      }
    }

    void restoreSession();

  }, []);

  // ========================================
  // GUARDAR SESIÓN
  // ========================================

  async function saveSession(
    result: AuthResult
  ): Promise<AuthResult> {

    if (!result.success) {
      return result;
    }

    if (
      !result.operator ||
      !isAllowedDemoOperator(result.operator)
    ) {
      return {
        success: false,
        message: 'La cuenta no está autorizada.',
      };
    }

    try {

      await AsyncStorage.setItem(
        SESSION_KEY,
        JSON.stringify(result.operator)
      );

      setOperator(result.operator);

      return result;

    } catch {

      return {
        success: false,
        message:
          'No se pudo guardar la sesión local.',
      };
    }
  }

  // ========================================
  // INICIAR SESIÓN
  // ========================================

  async function login(
    credentials: LoginCredentials
  ): Promise<AuthResult> {

    const email = credentials.email
      .trim()
      .toLowerCase();

    if (!email || !credentials.password) {
      return {
        success: false,
        message: 'Completa todos los campos.',
      };
    }

    if (isApiMode) {
      try {
        const result = await openActiveSession({
          email,
          password: credentials.password,
        });

        if (!result.success) {
          setOperator(null);

          return {
            success: false,
            message: result.message,
          };
        }

        setOperator(result.operator);

        return {
          success: true,
          operator: result.operator,
          message: result.message,
        };

      } catch {
        setOperator(null);

        return {
          success: false,
          message: 'No se pudo iniciar la sesion remota.',
        };
      }
    }

    // Cuenta de demostración

    if (email === DEMO_CREDENTIALS.email) {

      const result = await loginOperator({
        email,
        password: credentials.password,
      });

      return saveSession(result);
    }

    // Solicitudes registradas localmente.
    // No pueden generar sesiones.

    return loginLocalOperator({
      email,
      password: credentials.password,
    });
  }

  // ========================================
  // REGISTRAR SOLICITUD
  // ========================================

  async function register(
    credentials: RegisterCredentials
  ): Promise<AuthResult> {

    if (isApiMode) {
      return {
        success: false,
        message:
          'El registro remoto requiere el servicio de autorización administrativa.',
      };
    }

    return registerLocalOperator(credentials);
  }

  // ========================================
  // CERRAR SESIÓN
  // ========================================

  async function logout(): Promise<void> {

    if (isApiMode) {
      try {
        await closeActiveSession();
      } finally {
        setOperator(null);
      }

      return;
    }

    await AsyncStorage.removeItem(
      SESSION_KEY
    );

    setOperator(null);
  }

  // ========================================
  // PROVEEDOR
  // ========================================

  return (
    <AuthContext.Provider
      value={{
        operator,
        isLoading,
        isAuthenticated: operator !== null,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// ==========================================
// HOOK
// ==========================================

export function useAuth() {

  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      'useAuth debe utilizarse dentro de AuthProvider'
    );
  }

  return context;
}