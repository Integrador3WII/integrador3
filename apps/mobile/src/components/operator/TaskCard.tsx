import { REMOTE_STATUS_LABELS } from '../../adapters/remote-task.adapter';

import {
  View,
  Text,
  Pressable,
  StyleSheet,
} from 'react-native';

import {
  Shirt,
  ShoppingBag,
  Clock,
  ArrowRight,
  Package,
} from 'lucide-react-native';

import {
  getTaskAccessibilityLabel,
} from '../../constants/accessibility';

import type { Task } from '../../types/task';

// ==========================================
// PROPIEDADES
// ==========================================

interface Props {
  task: Task;
  onPress: () => void;
}

// ==========================================
// ESTADOS DE LOS PEDIDOS
// ==========================================

const STATUS: Record<
  string,
  {
    label: string;
    background: string;
    color: string;
  }
> = {
  pending: {
    label: 'Pendiente',
    background: '#EEEFE6',
    color: '#65736F',
  },

  production: {
    label: 'En producción',
    background: '#E5F0F3',
    color: '#1D4352',
  },

  review: {
    label: 'En revisión',
    background: '#F2EBD8',
    color: '#8A713D',
  },

  completed: {
    label: 'Finalizado',
    background: '#D8E8CE',
    color: '#52775C',
  },
};

// ==========================================
// PRIORIDADES
// ==========================================

const PRIORITIES: Record<
  string,
  {
    label: string;
    color: string;
  }
> = {
  high: {
    label: 'Alta',
    color: '#A64E45',
  },

  medium: {
    label: 'Media',
    color: '#96763C',
  },

  normal: {
    label: 'Normal',
    color: '#658473',
  },
};

// ==========================================
// TARJETA DEL PEDIDO
// ==========================================

export default function TaskCard({
  task,
  onPress,
}: Props) {

  const status = task.remoteStatus
    ? {
        label: REMOTE_STATUS_LABELS[task.remoteStatus],
        background: task.remoteStatus === 'blocked'
          ? '#FCE8E6'
          : '#D8E8CE',
        color: task.remoteStatus === 'blocked'
          ? '#A64E45'
          : '#1D4352',
      }
    : STATUS[task.status] ?? {
    label: task.status,
    background: '#EEEFE6',
    color: '#65736F',
  };

  const priority = task.source === 'remote'
    ? {
        label: task.remotePriority !== undefined
          ? String(task.remotePriority)
          : 'No disponible',
        color: '#65736F',
      }
    : PRIORITIES[task.priority] ?? {
    label: task.priority,
    color: '#65736F',
  };

  // ========================================
  // ICONO SEGÚN EL TIPO DE PRENDA
  // ========================================

  const GarmentIcon =
    task.source === 'remote'
      ? Package
      : task.garment === 'bag'
      ? ShoppingBag
      : task.garment === 'hoodie'
        ? Package
        : Shirt;

  // ========================================
  // ETIQUETA DE ACCESIBILIDAD
  // ========================================

  const accessibilityLabel = [

    getTaskAccessibilityLabel(
      task.code,
      task.title,
      status.label
    ),

    `Cliente: ${task.customer}`,

    `Cantidad: ${task.quantity} unidades`,

    `Prioridad: ${priority.label}`,

    `Fecha de entrega: ${task.deadline}`,

  ].join('. ');

  // ========================================
  // INTERFAZ
  // ========================================

  return (
    <Pressable

      onPress={onPress}

      accessible={true}

      accessibilityRole="button"

      accessibilityLabel={accessibilityLabel}

      accessibilityHint="Abre los detalles del pedido"

      style={({ pressed }) => [
        styles.card,
        pressed && styles.pressed,
      ]}

    >

      {/* INFORMACIÓN PRINCIPAL */}

      <View style={styles.mainRow}>

        {/* ILUSTRACIÓN DE LA PRENDA */}

        <View style={styles.illustration}>

          <GarmentIcon
            size={48}
            strokeWidth={1.3}
            color="#1D4352"
          />

        </View>

        {/* INFORMACIÓN DEL PEDIDO */}

        <View style={styles.information}>

          <View style={styles.codeRow}>

            <Text style={styles.code}>
              {task.code}
            </Text>

            <Text
              style={[
                styles.priority,
                {
                  color: priority.color,
                },
              ]}
            >
              ● {priority.label}
            </Text>

          </View>

          <Text style={styles.title}>
            {task.title}
          </Text>

          <Text style={styles.customer}>
            {task.customer}
          </Text>

          <Text style={styles.quantity}>
            {task.quantity} unidades
          </Text>

        </View>

      </View>

      {/* SEPARADOR */}

      <View style={styles.divider} />

      {/* ESTADO Y FECHA DE ENTREGA */}

      <View style={styles.bottomRow}>

        {/* ESTADO DEL PEDIDO */}

        <View
          style={[
            styles.status,
            {
              backgroundColor: status.background,
            },
          ]}
        >

          <Text
            style={[
              styles.statusText,
              {
                color: status.color,
              },
            ]}
          >
            {status.label}
          </Text>

        </View>

        {/* FECHA DE ENTREGA */}

        <View style={styles.deadline}>

          <Clock
            size={14}
            color="#65736F"
          />

          <Text style={styles.deadlineText}>
            {task.deadline}
          </Text>

        </View>

        {/* ICONO DE NAVEGACIÓN */}

        <ArrowRight
          size={19}
          color="#1D4352"
        />

      </View>

    </Pressable>
  );
}

// ==========================================
// ESTILOS
// ==========================================

const styles = StyleSheet.create({

  card: {
    backgroundColor: '#FAFBF5',

    borderRadius: 18,

    borderWidth: 1,

    borderColor: '#DDE3D9',

    padding: 15,

    gap: 14,

    boxShadow:
      '0px 4px 14px rgba(29, 67, 82, 0.06)',
  },

  pressed: {
    opacity: 0.8,
  },

  mainRow: {
    flexDirection: 'row',

    alignItems: 'center',

    gap: 13,
  },

  illustration: {
    width: 82,

    height: 100,

    borderRadius: 13,

    backgroundColor: '#E8EEE3',

    alignItems: 'center',

    justifyContent: 'center',
  },

  information: {
    flex: 1,

    minWidth: 0,

    gap: 6,
  },

  codeRow: {
    flexDirection: 'row',

    alignItems: 'center',

    flexWrap: 'wrap',

    gap: 8,
  },

  code: {
    fontSize: 11,

    fontWeight: '600',

    color: '#65736F',
  },

  priority: {
    fontSize: 11,

    fontWeight: '600',
  },

  title: {
    fontSize: 17,

    fontWeight: '700',

    color: '#1D4352',
  },

  customer: {
    fontSize: 13,

    color: '#65736F',
  },

  quantity: {
    fontSize: 12,

    color: '#65736F',
  },

  divider: {
    height: 1,

    backgroundColor: '#DDE3D9',
  },

  bottomRow: {
    flexDirection: 'row',

    alignItems: 'center',

    justifyContent: 'space-between',

    flexWrap: 'wrap',

    gap: 8,
  },

  status: {
    paddingHorizontal: 10,

    paddingVertical: 7,

    borderRadius: 8,
  },

  statusText: {
    fontSize: 11,

    fontWeight: '600',
  },

  deadline: {
    flexDirection: 'row',

    alignItems: 'center',

    gap: 5,

    flexShrink: 1,
  },

  deadlineText: {
    fontSize: 11,

    color: '#65736F',
  },

});
