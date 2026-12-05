
import type {
  AuthResult,
  LoginCredentials,
  Operator,
} from '../types/auth';

export const DEMO_CREDENTIALS = {
  email: 'operador@textilflow.demo',
  password: 'demo123',
};

const DEMO_OPERATOR: Operator = {
  id: 'operator-demo-001',
  fullName: 'Natalia',
  email: DEMO_CREDENTIALS.email,
  role: 'operator',
  isActive: true,
  initials: 'HA',
};

export async function loginOperator(
  credentials: LoginCredentials
): Promise<AuthResult> {

  await new Promise<void>((resolve) => {
    setTimeout(resolve, 600);
  });

  const email = credentials.email
    .trim()
    .toLowerCase();

  const password = credentials.password;

  if (!email || !password) {
    return {
      success: false,
      message: 'Completa todos los campos.',
    };
  }

  if (
    email !== DEMO_CREDENTIALS.email ||
    password !== DEMO_CREDENTIALS.password
  ) {
    return {
      success: false,
      message: 'Correo o contraseña incorrectos.',
    };
  }

  if (!DEMO_OPERATOR.isActive) {
    return {
      success: false,
      message: 'La cuenta del operador está inactiva.',
    };
  }

  return {
    success: true,
    operator: { ...DEMO_OPERATOR },
  };
}
