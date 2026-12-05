
import {
  useCallback,
  useRef,
  useEffect,
} from 'react';

import {
  AppState,
} from 'react-native';

import {
  useFocusEffect,
} from 'expo-router';

// ==========================================
// CONTROL DEL CICLO DE VIDA DE LA CÁMARA
// ==========================================

export function useCameraLifecycle(
  onDeactivate: () => void
) {

  const callbackRef = useRef(onDeactivate);

  // ========================================
  // MANTENER ACTUALIZADA LA FUNCIÓN
  // ========================================

  useEffect(() => {

    callbackRef.current = onDeactivate;

  }, [onDeactivate]);

  // ========================================
  // CONTROLAR EL ESTADO DE LA PANTALLA
  // ========================================

  useFocusEffect(

    useCallback(() => {

      // ====================================
      // CONTROLAR EL ESTADO DE LA APLICACIÓN
      // ====================================

      const subscription =
        AppState.addEventListener(
          'change',
          (nextState) => {

            if (nextState !== 'active') {

              callbackRef.current();

            }

          }
        );

      // ====================================
      // LIMPIEZA AL ABANDONAR LA PANTALLA
      // ====================================

      return () => {

        subscription.remove();

        callbackRef.current();

      };

    }, [])

  );

}
