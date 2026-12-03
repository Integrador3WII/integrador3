
import {
  Children,
  type ReactNode,
} from 'react';

import {
  View,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import {
  useResponsive,
} from '../../hooks/useResponsive';

// ==========================================
// PROPIEDADES
// ==========================================

interface Props {

  children: ReactNode;

  forceSingleColumn?: boolean;

  style?: StyleProp<ViewStyle>;

}

// ==========================================
// CUADRÍCULA ADAPTABLE
// ==========================================

export default function ResponsiveGrid({

  children,

  forceSingleColumn = false,

  style,

}: Props) {

  const {
    useSingleColumn,
    gap,
  } = useResponsive();

  const singleColumn =
    forceSingleColumn ||
    useSingleColumn;

  const items =
    Children.toArray(children);

  return (

    <View

      style={[
        styles.container,
        {
          rowGap: gap,
          columnGap: gap,
        },
        style,
      ]}

    >

      {items.map((item, index) => (

        <View

          key={index}

          style={[

            styles.item,

            singleColumn
              ? styles.fullWidth
              : styles.halfWidth,

          ]}

        >

          {item}

        </View>

      ))}

    </View>

  );

}

// ==========================================
// ESTILOS
// ==========================================

const styles = StyleSheet.create({

  container: {

    width: '100%',

    flexDirection: 'row',

    flexWrap: 'wrap',

    alignItems: 'stretch',

  },

  item: {

    minWidth: 0,

  },

  fullWidth: {

    flexBasis: '100%',

    flexGrow: 1,

  },

  halfWidth: {

    flexBasis: '45%',

    flexGrow: 1,

  },

});
