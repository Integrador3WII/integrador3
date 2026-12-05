export const COLORS = {
  primary: '#1D4352',
  primaryDark: '#163440',
  primaryLight: '#315E6B',

  background: '#F3F5EF',
  surface: '#FAFBF5',
  white: '#FFFFFF',

  accent: '#D8E8CE',
  accentDark: '#80A58F',

  text: '#1D4352',
  textSecondary: '#52616B',
  textMuted: '#87928D',

  border: '#E1E5DB',

  pending: '#EEEFE6',
  production: '#E5F0F3',
  review: '#D8E8CE',
  completed: '#DCEBDD',

  priorityHigh: '#F2EBD8',
  priorityMedium: '#E5F0F3',
  priorityLow: '#EEEFE6',

  success: '#397451',
  warning: '#A47A35',
  error: '#B94A48',

  transparent: 'transparent',
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 40,
} as const;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  full: 999,
} as const;

export const FONT_SIZE = {
  xs: 11,
  sm: 13,
  md: 15,
  lg: 18,
  xl: 22,
  xxl: 28,
  title: 32,
} as const;

export const THEME = {
  colors: COLORS,
  spacing: SPACING,
  radius: RADIUS,
  fontSize: FONT_SIZE,
} as const;