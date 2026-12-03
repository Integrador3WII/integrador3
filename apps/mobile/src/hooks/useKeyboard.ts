
import {
  useEffect,
  useState,
} from 'react';

import {
  Keyboard,
  Platform,
} from 'react-native';

// ==========================================
// ESTADO DEL TECLADO
// ==========================================

interface KeyboardState {

  visible: boolean;

  height: number;

}

// ==========================================
// CONTROLADOR DEL TECLADO
// ==========================================

export function useKeyboard() {

  const [state, setState] =
    useState<KeyboardState>({

      visible: false,

      height: 0,

    });

  useEffect(() => {

    if (Platform.OS === 'web') {

      return;

    }

    const showSubscription =
      Keyboard.addListener(

        'keyboardDidShow',

        event => {

          setState({

            visible: true,

            height:
              event.endCoordinates.height,

          });

        }

      );

    const hideSubscription =
      Keyboard.addListener(

        'keyboardDidHide',

        () => {

          setState({

            visible: false,

            height: 0,

          });

        }

      );

    // ======================================
    // LIMPIAR EVENTOS
    // ======================================

    return () => {

      showSubscription.remove();

      hideSubscription.remove();

    };

  }, []);

  // ========================================
  // CERRAR TECLADO
  // ========================================

  function dismissKeyboard() {

    Keyboard.dismiss();

  }

  return {

    keyboardVisible: state.visible,

    keyboardHeight: state.height,

    dismissKeyboard,

  };

}
