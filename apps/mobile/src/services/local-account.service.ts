import { Platform } from 'react-native';

import AsyncStorage from
  '@react-native-async-storage/async-storage';

import * as Crypto from 'expo-crypto';

import { pbkdf2Async } from '@noble/hashes/pbkdf2';
import { sha256 } from '@noble/hashes/sha256';

import {
  bytesToHex,
  hexToBytes,
} from '@noble/hashes/utils';

import { getInitials } from '../utils/getInitials';

import type {
  Operator,
  AuthResult,
  LoginCredentials,
  RegisterCredentials,
  OperatorAuthorizationStatus,
} from '../types/auth';

// ============================================
// CONFIGURACIÓN
// ============================================

const ACCOUNTS_KEY =
  '@textilflow/local-accounts/v1';

const DEMO_EMAIL =
  'operador@textilflow.demo';

// Exclusivamente para demostración local.

const ITERATIONS =
  Platform.OS === 'web'
    ? 600000
    : 100000;

export const PENDING_AUTHORIZATION_MESSAGE =
  'Tu solicitud está pendiente de autorización administrativa.';

export const LOCAL_REGISTRATION_MESSAGE =
  'Solicitud guardada en este dispositivo. Pendiente de autorización. Todavía no se ha enviado al servidor.';

// ============================================
// TIPOS
// ============================================

interface LocalAccount {
  operator: Operator;
  salt: string;
  passwordHash: string;
  iterations: number;
  createdAt: string;
  authorizationStatus?: OperatorAuthorizationStatus;
}

let registering = false;

// ============================================
// CONSULTAR CUENTAS
// ============================================

async function readAccounts(): Promise<LocalAccount[]> {

  const stored = await AsyncStorage.getItem(
    ACCOUNTS_KEY
  );

  if (!stored) {
    return [];
  }

  const parsed = JSON.parse(stored);

  if (!Array.isArray(parsed)) {
    throw new Error(
      'El registro de cuentas locales es inválido.'
    );
  }

  return parsed;
}

// ============================================
// PROTECCIÓN DE CONTRASEÑAS
// ============================================

async function hashPassword(
  password: string,
  salt: string,
  iterations: number
): Promise<string> {

  const hash = await pbkdf2Async(
    sha256,
    password,
    hexToBytes(salt),
    {
      c: iterations,
      dkLen: 32,
      asyncTick: 10,
    }
  );

  return bytesToHex(hash);
}

// ============================================
// COMPARACIÓN DE HASHES
// ============================================

function compareHashes(
  first: string,
  second: string
): boolean {

  if (first.length !== second.length) {
    return false;
  }

  let difference = 0;

  for (let i = 0; i < first.length; i++) {

    difference |=
      first.charCodeAt(i) ^
      second.charCodeAt(i);
  }

  return difference === 0;
}

// ============================================
// REGISTRO DE SOLICITUD
// ============================================

export async function registerLocalOperator(
  credentials: RegisterCredentials
): Promise<AuthResult> {

  const fullName = credentials.fullName
    .trim()
    .replace(/\s+/g, ' ');

  const email = credentials.email
    .trim()
    .toLowerCase();

  const password = credentials.password;

  // Campos obligatorios

  if (
    !fullName ||
    !email ||
    !password ||
    !credentials.confirmPassword
  ) {
    return {
      success: false,
      message: 'Completa todos los campos.',
    };
  }

  // Nombre

  if (
    fullName.length < 3 ||
    fullName.length > 100
  ) {
    return {
      success: false,
      message: 'Ingresa un nombre válido.',
    };
  }

  // Correo electrónico

  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.length > 254
  ) {
    return {
      success: false,
      message: 'Ingresa un correo válido.',
    };
  }

  // Contraseña

  if (
    password.length < 8 ||
    password.length > 128
  ) {
    return {
      success: false,
      message:
        'La contraseña debe tener entre 8 y 128 caracteres.',
    };
  }

  if (
    password !== credentials.confirmPassword
  ) {
    return {
      success: false,
      message: 'Las contraseñas no coinciden.',
    };
  }

  // Proteger cuenta de demostración

  if (email === DEMO_EMAIL) {
    return {
      success: false,
      message: 'Este correo ya está registrado.',
    };
  }

  // Evitar operaciones simultáneas

  if (registering) {
    return {
      success: false,
      message: 'Ya existe un registro en proceso.',
    };
  }

  registering = true;

  try {

    const accounts = await readAccounts();

    const exists = accounts.some(
      (account) =>
        account.operator.email === email
    );

    if (exists) {
      return {
        success: false,
        message: 'Este correo ya está registrado.',
      };
    }

    // Generar salt

    const salt = bytesToHex(
      await Crypto.getRandomBytesAsync(16)
    );

    // Proteger contraseña

    const passwordHash = await hashPassword(
      password,
      salt,
      ITERATIONS
    );

    // Crear perfil SIN autorización

    const operator: Operator = {
      id: `operator-local-${Crypto.randomUUID()}`,
      fullName,
      email,
      role: 'operator',
      isActive: false,
      initials: getInitials(fullName),
    };

    // Crear solicitud pendiente

    const account: LocalAccount = {
      operator,
      salt,
      passwordHash,
      iterations: ITERATIONS,
      createdAt: new Date().toISOString(),
      authorizationStatus: 'pending',
    };

    // Guardar solicitud localmente

    await AsyncStorage.setItem(
      ACCOUNTS_KEY,
      JSON.stringify([
        ...accounts,
        account,
      ])
    );

    return {
      success: true,
      operator,
      authorizationStatus: 'pending',
      message: LOCAL_REGISTRATION_MESSAGE,
    };

  } catch (error) {

    console.error(
      '[AUTH] Error durante el registro.',
      error instanceof Error
        ? error.name
        : 'Error desconocido'
    );

    return {
      success: false,
      message:
        'No se pudo crear la cuenta. Intenta nuevamente.',
    };

  } finally {

    registering = false;
  }
}

// ============================================
// INICIAR SESIÓN LOCAL
// ============================================

export async function loginLocalOperator(
  credentials: LoginCredentials
): Promise<AuthResult> {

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

  try {

    const accounts = await readAccounts();

    const account = accounts.find(
      (item) => item.operator.email === email
    );

    if (!account) {
      return {
        success: false,
        message: 'Correo o contraseña incorrectos.',
      };
    }

    // Verificar contraseña antes de informar
    // el estado de autorización.

    const passwordHash = await hashPassword(
      password,
      account.salt,
      account.iterations
    );

    if (
      !compareHashes(
        passwordHash,
        account.passwordHash
      )
    ) {
      return {
        success: false,
        message: 'Correo o contraseña incorrectos.',
      };
    }

    // Rechazar roles diferentes de operador.

    if (account.operator.role !== 'operator') {
      return {
        success: false,
        message: 'La cuenta no está autorizada.',
      };
    }

    // Todas las cuentas locales permanecen
    // bloqueadas hasta la integración real.
    //
    // No confiar en isActive ni en un estado
    // approved almacenado en el dispositivo.
    //
    // Las cuentas antiguas también requieren
    // autorización administrativa.

    return {
      success: false,
      authorizationStatus: 'pending',
      message: PENDING_AUTHORIZATION_MESSAGE,
    };

  } catch (error) {

    console.error(
      '[AUTH] Error durante el inicio de sesión.',
      error instanceof Error
        ? error.name
        : 'Error desconocido'
    );

    return {
      success: false,
      message:
        'No se pudieron consultar las cuentas locales.',
    };
  }
}