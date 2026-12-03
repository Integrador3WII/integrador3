import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';

import AsyncStorage from
  '@react-native-async-storage/async-storage';

import { loginOperator } from '../services/auth.service';

import type {
  Operator,
  LoginCredentials,
  AuthResult,
} from '../types/auth';

const SESSION_KEY = '@textilflow/demo-session';

interface AuthContextType {
  operator: Operator | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (
    credentials: LoginCredentials
  ) => Promise<AuthResult>;
  logout: () => Promise<void>;
}

const AuthContext =
  createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [operator, setOperator] =
    useState<Operator | null>(null);

  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function restoreSession() {
      try {
        const session =
          await AsyncStorage.getItem(SESSION_KEY);

        if (session) {
          const savedOperator: Operator =
            JSON.parse(session);

          if (
            savedOperator.role === 'operator' &&
            savedOperator.isActive === true
          ) {
            setOperator(savedOperator);
          } else {
            await AsyncStorage.removeItem(SESSION_KEY);
          }
        }
      } catch (error) {
        console.error(
          'Error restaurando sesión:',
          error
        );
      } finally {
        setIsLoading(false);
      }
    }

    void restoreSession();
  }, []);

  async function login(
    credentials: LoginCredentials
  ): Promise<AuthResult> {
    const result = await loginOperator(credentials);

    if (result.success && result.operator) {
      try {
        await AsyncStorage.setItem(
          SESSION_KEY,
          JSON.stringify(result.operator)
        );

        setOperator(result.operator);
      } catch {
        return {
          success: false,
          message: 'No se pudo guardar la sesión local.',
        };
      }
    }

    return result;
  }

  async function logout() {
    await AsyncStorage.removeItem(SESSION_KEY);
    setOperator(null);
  }

  return (
    <AuthContext.Provider
      value={{
        operator,
        isLoading,
        isAuthenticated: operator !== null,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      'useAuth debe utilizarse dentro de AuthProvider'
    );
  }

  return context;
}