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

export interface AuthResult {
  success: boolean;
  operator?: Operator;
  message?: string;
}