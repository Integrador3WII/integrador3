
import {
  useWindowDimensions,
} from 'react-native';

// ==========================================
// PUNTOS DE ADAPTACIÓN
// ==========================================

export const BREAKPOINTS = {

  compact: 360,

  medium: 400,

  large: 600,

  tablet: 768,

} as const;

// ==========================================
// CONTROLADOR RESPONSIVE
// ==========================================

export function useResponsive() {

  const {
    width,
    height,
    fontScale,
    scale,
  } = useWindowDimensions();

  // ========================================
  // TAMAÑO DEL DISPOSITIVO
  // ========================================

  const isCompact =
    width < BREAKPOINTS.compact;

  const isMedium =
    width >= BREAKPOINTS.compact &&
    width < BREAKPOINTS.medium;

  const isLarge =
    width >= BREAKPOINTS.medium &&
    width < BREAKPOINTS.tablet;

  const isTablet =
    width >= BREAKPOINTS.tablet;

  const isLandscape =
    width > height;

  // ========================================
  // ESPACIADOS ADAPTABLES
  // ========================================

  const screenPadding =
    isCompact ? 12 : 20;

  const cardPadding =
    isCompact ? 12 : 18;

  const gap =
    isCompact ? 8 : 12;

  const maxContentWidth = 520;

  const contentWidth = Math.max(
    0,
    Math.min(
      width,
      maxContentWidth
    ) - screenPadding * 2
  );

  // ========================================
  // DISTRIBUCIÓN DE COMPONENTES
  // ========================================

  const useSingleColumn =
    isCompact || fontScale >= 1.4;

  const columns =
    useSingleColumn ? 1 : 2;

  const columnWidth = Math.max(
    0,
    (
      contentWidth -
      gap * (columns - 1)
    ) / columns
  );

  // ========================================
  // TAMAÑOS DE INTERFAZ
  // ========================================

  const buttonHeight =
    isCompact ? 50 : 54;

  const inputHeight = 52;

  const touchTarget = 48;

  // ========================================
  // EXPORTAR CONFIGURACIÓN
  // ========================================

  return {

    width,
    height,
    scale,
    fontScale,

    isCompact,
    isMedium,
    isLarge,
    isTablet,
    isLandscape,

    screenPadding,
    cardPadding,
    gap,

    contentWidth,
    maxContentWidth,

    useSingleColumn,
    columns,
    columnWidth,

    buttonHeight,
    inputHeight,
    touchTarget,

  };

}
