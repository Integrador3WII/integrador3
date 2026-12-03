
// ==========================================
// TEXTILFLOW - SISTEMA DE DISEÑO
// ==========================================

export const DESIGN_COLORS = {
  primary: '#1D4352',
  primaryLight: '#315563',

  background: '#F3F5EF',
  surface: '#FAFBF5',
  white: '#FFFFFF',

  text: '#1D4352',
  textSecondary: '#65736F',
  textMuted: '#89958F',

  accent: '#80A58F',
  green: '#D8E8CE',
  blue: '#E5F0F3',

  border: '#DDE3D9',
  neutral: '#E8EEE3',

  success: '#52775C',
  successLight: '#D8E8CE',

  warning: '#8B713B',
  warningLight: '#F2EBD8',

  danger: '#A64E45',
  dangerLight: '#F5E7E2',

  disabled: '#DDE3D9',
  disabledText: '#65736F',

  overlay: 'rgba(17,39,46,0.48)',
} as const;

// ==========================================
// TIPOGRAFÍA
// ==========================================

export const DESIGN_FONTS = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semibold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  extraBold: 'Manrope_800ExtraBold',
} as const;

export const DESIGN_FONT_SIZES = {
  xs: 10,
  sm: 12,
  body: 13,
  md: 15,
  lg: 19,
  xl: 24,
  title: 30,
  display: 36,
} as const;

// ==========================================
// ESPACIADO
// ==========================================

export const DESIGN_SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

// ==========================================
// BORDES
// ==========================================

export const DESIGN_RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  full: 999,
} as const;

// ==========================================
// DIMENSIONES
// ==========================================

export const DESIGN_LAYOUT = {
  maxWidth: 520,
  modalMaxWidth: 420,
  screenPadding: 20,
  buttonHeight: 54,
  inputHeight: 52,
  touchTarget: 48,
} as const;

// ==========================================
// ESTADOS DE PRODUCCIÓN
// ==========================================

export const DESIGN_STATUS = {
  pending: {
    label: 'Pendiente',
    background: '#F2EBD8',
    color: '#705A2C',
  },

  production: {
    label: 'En producción',
    background: '#E5F0F3',
    color: '#1D4352',
  },

  review: {
    label: 'En revisión',
    background: '#F2EBD8',
    color: '#705A2C',
  },

  completed: {
    label: 'Finalizado',
    background: '#D8E8CE',
    color: '#52775C',
  },
} as const;

// ==========================================
// SISTEMA DE DISEÑO GENERAL
// ==========================================

export const DESIGN_SYSTEM = {
  colors: DESIGN_COLORS,
  fonts: DESIGN_FONTS,
  fontSizes: DESIGN_FONT_SIZES,
  spacing: DESIGN_SPACING,
  radius: DESIGN_RADIUS,
  layout: DESIGN_LAYOUT,
  status: DESIGN_STATUS,
} as const;
