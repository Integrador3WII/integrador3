import { useEffect, useState } from 'react';

import {
  View,
  Text,
  Pressable,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';

import {
  Clock,
  RefreshCw,
  ArrowRight,
} from 'lucide-react-native';

import {
  loadRemoteHistory,
  getRemoteOrderStatusLabel,
  type RemoteHistoryItem,
} from '../../services/remote-history.service';

import {
  OPERATOR_COLORS as C,
  OPERATOR_FONTS as F,
} from '../../constants/operatorTheme';

interface Props {
  operatorId: string;
  taskId: string;
  orderId: string;
}

export default function RemoteOrderHistory({
  operatorId,
  taskId,
  orderId,
}: Props) {
  const [items, setItems] =
    useState<RemoteHistoryItem[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState('');

  const [revision, setRevision] =
    useState(0);

  useEffect(() => {
    let active = true;

    setLoading(true);
    setError('');
    setItems([]);

    loadRemoteHistory(
      operatorId,
      taskId,
      orderId
    )
      .then(result => {
        if (active) {
          setItems(result);
        }
      })
      .catch(err => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'No se pudo cargar el historial.'
          );
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [
    operatorId,
    taskId,
    orderId,
    revision,
  ]);

  return (
    <View style={styles.container}>

      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>
            Historial del pedido
          </Text>

          <Text style={styles.description}>
            Cambios registrados en el servidor
          </Text>
        </View>

        <Pressable
          disabled={loading}
          accessibilityLabel="Actualizar historial"
          onPress={() =>
            setRevision(value => value + 1)
          }
          style={styles.refresh}
        >
          <RefreshCw
            size={19}
            color={C.primary}
          />
        </Pressable>
      </View>

      {loading ? (
        <ActivityIndicator
          color={C.primary}
          size="small"
        />
      ) : error ? (
        <Text style={styles.error}>
          {error}
        </Text>
      ) : items.length === 0 ? (
        <Text style={styles.description}>
          No existen cambios registrados.
        </Text>
      ) : (
        items.map(item => (
          <View
            key={item.id}
            style={styles.item}
          >
            <View style={styles.icon}>
              <Clock
                size={19}
                color={C.primary}
              />
            </View>

            <View style={styles.info}>
              <Text style={styles.status}>
                {getRemoteOrderStatusLabel(
                  item.to_status
                )}
              </Text>

              <View style={styles.transition}>
                <Text style={styles.description}>
                  {getRemoteOrderStatusLabel(
                    item.from_status
                  )}
                </Text>

                <ArrowRight
                  size={14}
                  color={C.primary}
                />

                <Text style={styles.description}>
                  {getRemoteOrderStatusLabel(
                    item.to_status
                  )}
                </Text>
              </View>

              <Text style={styles.date}>
                {new Date(
                  item.created_at
                ).toLocaleString('es-BO')}
              </Text>
            </View>
          </View>
        ))
      )}

      <Text style={styles.description}>
        Se muestran hasta 100 registros del pedido.
      </Text>

    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 16,
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#DDE3D9',
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },

  headerText: {
    flex: 1,
    gap: 5,
  },

  title: {
    fontFamily: F.bold,
    fontSize: 16,
    color: C.primary,
  },

  description: {
    fontSize: 12,
    color: '#65736F',
    lineHeight: 18,
  },

  refresh: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#D8E8CE',
    alignItems: 'center',
    justifyContent: 'center',
  },

  item: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E9EDE7',
  },

  icon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#D8E8CE',
    alignItems: 'center',
    justifyContent: 'center',
  },

  info: {
    flex: 1,
    gap: 6,
  },

  status: {
    fontFamily: F.bold,
    fontSize: 14,
    color: C.primary,
  },

  transition: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },

  date: {
    fontSize: 11,
    color: '#65736F',
  },

  error: {
    fontSize: 13,
    color: '#A64E45',
    lineHeight: 20,
  },
});
