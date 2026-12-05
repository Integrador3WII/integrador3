
import {
  View,
  Text,
  StyleSheet,
  Pressable,
} from 'react-native';

import {
  List,
  Clock,
  ShieldCheck,
  Check,
} from 'lucide-react-native';

import {
  OPERATOR_COLORS as C,
  OPERATOR_FONTS as F,
} from '../../constants/operatorTheme';

import type { TaskStatus } from '../../types/task';

interface Props {
  title: string;
  count: number;
  status: TaskStatus;
  onPress: () => void;
}

const CONFIG = {
  pending: {
    icon: List,
    color: C.neutral,
  },
  production: {
    icon: Clock,
    color: C.blue,
  },
  review: {
    icon: ShieldCheck,
    color: C.green,
  },
  completed: {
    icon: Check,
    color: C.neutral,
  },
};

export default function StatCard({
  title,
  count,
  status,
  onPress,
}: Props) {
  const config = CONFIG[status];
  const Icon = config.icon;

  return (
    <Pressable
      style={styles.card}
      onPress={onPress}
      accessibilityRole="button"
    >
      <View style={styles.top}>
        <Text style={styles.title}>
          {title}
        </Text>

        <View
          style={[
            styles.iconBox,
            { backgroundColor: config.color },
          ]}
        >
          <Icon
            size={20}
            color={C.primary}
            strokeWidth={1.7}
          />
        </View>
      </View>

      <View style={styles.bottom}>
        <Text style={styles.number}>
          {String(count).padStart(2, '0')}
        </Text>

        <Text style={styles.caption}>
          asignadas a ti
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minWidth: 0,
    minHeight: 125,
    backgroundColor: C.surface,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: C.border,
    padding: 15,
    justifyContent: 'space-between',
  },

  top: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },

  title: {
    flex: 1,
    fontFamily: F.medium,
    fontSize: 13,
    lineHeight: 20,
    color: C.secondary,
  },

  iconBox: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },

  bottom: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexWrap: 'wrap',
    gap: 7,
  },

  number: {
    fontFamily: F.extraBold,
    fontSize: 30,
    color: C.primary,
  },

  caption: {
    fontFamily: F.medium,
    fontSize: 10,
    color: C.secondary,
  },
});
