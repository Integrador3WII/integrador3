
import { View, Text, StyleSheet } from 'react-native';

import Svg, {
  Rect,
  G,
  Path,
} from 'react-native-svg';

import {
  LOGIN_COLORS,
  LOGIN_FONTS,
} from '../constants/loginTheme';

interface TextileMarkProps {
  size?: number;
  boxed?: boolean;
}

export function TextileMark({
  size = 48,
  boxed = true,
}: TextileMarkProps) {
  const color = boxed
    ? LOGIN_COLORS.white
    : LOGIN_COLORS.primary;

  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
    >
      {boxed && (
        <Rect
          x="0"
          y="0"
          width="64"
          height="64"
          rx="15"
          fill={LOGIN_COLORS.primary}
        />
      )}

      <G
        stroke={color}
        strokeWidth="3.8"
        strokeLinecap="round"
        fill="none"
      >
        <Path d="M14 24 L22 32" />
        <Path d="M25 35 L40 50" />

        <Path d="M21 17 L34 30" />
        <Path d="M38 34 L47 43" />

        <Path d="M30 12 L43 25" />
        <Path d="M47 29 L53 35" />

        <Path d="M12 36 L24 24" />
        <Path d="M28 20 L36 12" />

        <Path d="M19 43 L30 32" />
        <Path d="M34 28 L45 17" />

        <Path d="M27 51 L40 38" />
        <Path d="M44 34 L52 26" />

        <Path d="M14 47 L19 52" />
        <Path d="M45 46 L50 51" />
      </G>
    </Svg>
  );
}

export default function TextilLogo() {
  return (
    <View style={styles.container}>
      <TextileMark size={46} />

      <Text
        style={styles.logoText}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        textilflow.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },

  logoText: {
    flexShrink: 1,
    fontSize: 33,
    fontFamily: LOGIN_FONTS.extraBold,
    color: LOGIN_COLORS.primary,
    letterSpacing: -1.5,
  },
});
