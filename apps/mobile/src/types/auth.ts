export type OperatorAuthorizationStatus =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'suspended';

export interface Operator {
  id: string;
  fullName: string;
  email: string;
  role: 'operator';
  isActive: boolean;
  initials: string;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface RegisterCredentials {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export interface AuthResult {
  success: boolean;
  operator?: Operator;
  message?: string;
  authorizationStatus?: OperatorAuthorizationStatus;
}