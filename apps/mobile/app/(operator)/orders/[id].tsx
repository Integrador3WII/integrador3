import RemoteOrderHistory from '../../../src/components/operator/RemoteOrderHistory';
import { validateTaskProgress } from '../../../src/services/operator-validation.service';
import { getTaskStatusLabel } from '../../../src/services/task-display.service';
import { ROUTES as TEXTILFLOW_ROUTES } from '../../../src/navigation/routes';


import { useState } from 'react';

import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Modal,
} from 'react-native';

import {
  useRouter,
  useLocalSearchParams,
} from 'expo-router';

import {
  SafeAreaView,
} from 'react-native-safe-area-context';

import {
  ArrowLeft,
  ArrowRight,
  User,
  Package,
  Shirt,
  Clock,
  CheckCircle2,
  Circle,
  CircleDot,
  ShieldCheck,
  History,
  X,
} from 'lucide-react-native';

import {
  useTasks,
} from '../../../src/context/TaskContext';

import {
  getProgress,
  getActionLabel,
  getAllowedTransitions,
} from '../../../src/services/task.service';

import {
  STATUS_LABELS,
  PRIORITY_LABELS,
  type TaskStatus,
  type GarmentType,
} from '../../../src/types/task';

import {
  OPERATOR_COLORS as C,
  OPERATOR_FONTS as F,
} from '../../../src/constants/operatorTheme';

const STAGES: TaskStatus[] = [
  'pending',
  'production',
  'review',
  'completed',
];

const GARMENT_LABELS: Record<
  GarmentType,
  string
> = {
  polo: 'Polo',
  shirt: 'Camiseta',
  hoodie: 'Sudadera',
  bag: 'Bolsa de tela',
};

export default function OrderDetailScreen() {
  const router = useRouter();

  const { id } = useLocalSearchParams<{
    id: string;
  }>();

  const {
    getTask,
    getHistory,
    updateStatus,
    isLoading,
    isSaving: isSavingContext,
    error,
    reload,
  } = useTasks();

  const [observation, setObservation] =
    useState('');

  const [message, setMessage] =
    useState('');

  const [success, setSuccess] =
    useState('');

  const [confirm, setConfirm] =
    useState(false);
  const [savingProgress, setSavingProgress] = useState(false);
  const isSaving = isSavingContext || savingProgress;

  const task = getTask(id ?? '');

  // ==========================================
  // NAVEGACIÓN
  // ==========================================

  function goBack() {
    router.replace(TEXTILFLOW_ROUTES.tasks);
  }

  function openQuality() {
    if (
      !task ||
      task.status !== 'review' ||
      isSaving
    ) {
      return;
    }

    router.push({
      pathname: TEXTILFLOW_ROUTES.quality,
      params: {
        id: task.id,
      },
    });
  }

  // ==========================================
  // ESTADO DE CARGA
  // ==========================================

  if (isLoading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator
          size="large"
          color={C.primary}
        />

        <Text style={styles.description}>
          Cargando pedido...
        </Text>
      </SafeAreaView>
    );
  }

  // ==========================================
  // PEDIDO NO DISPONIBLE
  // ==========================================

  if (error || !task) {
    return (
      <SafeAreaView style={styles.center}>
        <Package
          size={48}
          color={C.accent}
        />

        <Text style={styles.sectionTitle}>
          Pedido no disponible
        </Text>

        <Text style={styles.description}>
          {error ||
            'El pedido no existe o no está asignado a tu cuenta.'}
        </Text>

        {error !== '' && (
          <Pressable
            style={styles.primaryButton}
            onPress={() => void reload()}
          >
            <Text style={styles.primaryText}>
              Reintentar
            </Text>
          </Pressable>
        )}

        <Pressable
          style={styles.secondaryButton}
          onPress={goBack}
        >
          <Text style={styles.secondaryText}>
            Volver a mis tareas
          </Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  // ==========================================
  // INFORMACIÓN DEL PEDIDO
  // ==========================================

  const currentTask = task;

  const progress =
    getProgress(currentTask.status);

  const currentStage =
    STAGES.indexOf(currentTask.status);

  const history =
    getHistory(currentTask.id);

  // Las inspecciones de calidad se gestionan
  // exclusivamente desde su propia pantalla.

  const nextStatus =
    currentTask.status === 'pending' ||
    currentTask.status === 'production'
      ? getAllowedTransitions(
          currentTask.status
        )[0]
      : undefined;

  // ==========================================
  // ACTUALIZAR ESTADO
  // ==========================================

  async function handleUpdate() {
    if (!nextStatus || isSaving) {
      return;
    }

    setConfirm(false);
    setMessage('');
    setSuccess('');
    setSavingProgress(true);

    try {
      if (currentTask.source === 'remote') {
        const validationMessage =
          await validateTaskProgress(
            currentTask.operatorId,
            currentTask
          );
        await reload();

        setSuccess(validationMessage);
        return;
      }

      await updateStatus(
        currentTask.id,
        nextStatus,
        observation
      );

      setObservation('');

      setSuccess(
        'El progreso se guardó correctamente.'
      );

    } catch (err) {
      setMessage(
        err instanceof Error
          ? err.message
          : 'No se pudo guardar el cambio.'
      );
    } finally {
      setSavingProgress(false);
    }
  }

  // ==========================================
  // INTERFAZ PRINCIPAL
  // ==========================================

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.shell}>

        {/* ENCABEZADO */}

        <View style={styles.header}>
          <Pressable
            style={styles.backButton}
            onPress={goBack}
            accessibilityRole="button"
            accessibilityLabel="Volver a mis tareas"
          >
            <ArrowLeft
              size={21}
              color={C.primary}
            />
          </Pressable>

          <View style={{ flex: 1 }}>
            <Text style={styles.brand}>
              textilflow.
            </Text>

            <Text style={styles.caption}>
              Mi espacio / Detalle del pedido
            </Text>
          </View>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
        >

          {/* IDENTIFICADOR DE SECCIÓN */}

          <View style={styles.eyebrow}>
            <View style={styles.dot} />

            <Text style={styles.eyebrowText}>
              DETALLE DE PRODUCCIÓN
            </Text>
          </View>

          {/* TARJETA PRINCIPAL */}

          <View style={styles.hero}>
            <Text style={styles.heroCode}>
              PEDIDO · {currentTask.code}
            </Text>

            <Text style={styles.heroTitle}>
              {currentTask.title}
            </Text>

            <Text style={styles.heroDescription}>
              {currentTask.customer}
              {' · '}
              {currentTask.quantity} unidades
            </Text>

            <View style={styles.badges}>

              <View style={styles.statusBadge}>
                <Text style={styles.badgeText}>
                  {getTaskStatusLabel(currentTask)}
                </Text>
              </View>

              <View style={styles.priorityBadge}>
                <Text style={styles.badgeText}>
                  {PRIORITY_LABELS[
                    currentTask.priority
                  ]}
                </Text>
              </View>

            </View>
          </View>

          {/* INFORMACIÓN DEL PEDIDO */}

          <Text style={styles.sectionTitle}>
            Información del pedido
          </Text>

          <View style={styles.card}>

            <InfoRow
              icon={User}
              label="Cliente"
              value={currentTask.customer}
            />

            <InfoRow
              icon={Package}
              label="Cantidad"
              value={
                `${currentTask.quantity} unidades`
              }
            />

            <InfoRow
              icon={Shirt}
              label="Tipo de prenda"
              value={
                GARMENT_LABELS[
                  currentTask.garment
                ]
              }
            />

            <InfoRow
              icon={Clock}
              label="Fecha de entrega"
              value={currentTask.deadline}
            />

          </View>

          {/* PROGRESO DE PRODUCCIÓN */}

          <Text style={styles.sectionTitle}>
            Progreso de producción
          </Text>

          <View style={styles.card}>

            <View style={styles.progressHeader}>
              <Text style={styles.description}>
                Progreso por etapas
              </Text>

              <Text style={styles.percentage}>
                {progress}%
              </Text>
            </View>

            {/* BARRA DE PROGRESO */}

            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${progress}%`,
                  },
                ]}
              />
            </View>

            {/* LÍNEA DE TIEMPO */}

            <View style={styles.timeline}>
              {STAGES.map((stage, index) => {

                const finished =
                  index < currentStage;

                const active =
                  index === currentStage;

                const Icon = finished
                  ? CheckCircle2
                  : active
                    ? CircleDot
                    : Circle;

                return (
                  <View key={stage}>

                    <View style={styles.stageRow}>
                      <Icon
                        size={25}
                        color={
                          finished || active
                            ? C.accent
                            : '#BBC8BF'
                        }
                      />

                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.stageText,
                            active &&
                              styles.activeStage,
                          ]}
                        >
                          {STATUS_LABELS[stage]}
                        </Text>

                        {active && (
                          <Text
                            style={styles.stageCaption}
                          >
                            Estado actual
                          </Text>
                        )}
                      </View>
                    </View>

                    {index < STAGES.length - 1 && (
                      <View
                        style={styles.timelineLine}
                      />
                    )}

                  </View>
                );
              })}
            </View>

          </View>

          {/* ACTUALIZACIÓN DE ESTADO */}

          {nextStatus ? (
            <View style={styles.actionSection}>

              <Text style={styles.sectionTitle}>
                Actualizar progreso
              </Text>

              <Text style={styles.description}>
                Registra el avance de producción
                de este pedido.
              </Text>

              <TextInput
          accessibilityLabel="Observaciones de producción"
                value={observation}
                onChangeText={setObservation}
                placeholder="Observaciones opcionales..."
                placeholderTextColor="#89958F"
                multiline
                maxLength={500}
                editable={!isSaving}
                textAlignVertical="top"
                style={styles.input}
              />

              <Text style={styles.caption}>
                {observation.length}/500 caracteres
              </Text>

              <Pressable
                disabled={isSaving}
                onPress={() => setConfirm(true)}
                style={[
                  styles.primaryButton,
                  isSaving && { opacity: 0.6 },
                ]}
              >
                {isSaving ? (
                  <ActivityIndicator
                    color="#FFFFFF"
                  />
                ) : (
                  <>
                    <Text style={styles.primaryText}>
                      {getActionLabel(
                        currentTask.status
                      )}
                    </Text>

                    <ArrowRight
                      size={20}
                      color="#FFFFFF"
                    />
                  </>
                )}
              </Pressable>

            </View>
          ) : (
            <View style={styles.qualityCard}>

              <ShieldCheck
                size={28}
                color={C.primary}
              />

              <View style={{ flex: 1, gap: 5 }}>

                <Text style={styles.infoValue}>
                  {getActionLabel(
                    currentTask.status
                  )}
                </Text>

                <Text style={styles.description}>
                  {currentTask.status === 'review'
                    ? 'Este pedido requiere una inspección de calidad antes de finalizar.'
                    : 'El proceso de producción ha finalizado.'}
                </Text>

              </View>

            </View>
          )}

          {/* ================================= */}
          {/* NUEVO BOTÓN DE CONTROL DE CALIDAD */}
          {/* ================================= */}

          {currentTask.status === 'review' && (
            <Pressable
              disabled={isSaving}
              onPress={openQuality}
              accessibilityRole="button"
              accessibilityLabel="Realizar control de calidad"
              style={({ pressed }) => [
                styles.primaryButton,
                pressed && styles.pressed,
                isSaving && styles.disabled,
              ]}
            >
              <ShieldCheck
                size={21}
                color="#FFFFFF"
              />

              <Text style={styles.primaryText}>
                Realizar control de calidad
              </Text>

              <ArrowRight
                size={20}
                color="#FFFFFF"
              />

            </Pressable>
          )}

          {/* MENSAJE DE ÉXITO */}

          {success !== '' && (
            <View
              style={styles.successCard}
              accessibilityLiveRegion="polite"
            >
              <CheckCircle2
                size={22}
                color="#52775C"
              />

              <Text style={styles.successText}>
                {success}
              </Text>
            </View>
          )}

          {/* MENSAJE DE ERROR */}

          {message !== '' && (
            <View
              style={styles.errorCard}
              accessibilityLiveRegion="polite"
            >
              <Text style={styles.errorText}>
                No se guardó el cambio. {message}
              </Text>
            </View>
          )}


          {/* HISTORIAL DE INSPECCIONES */}

          <View style={styles.card}>

            <View style={styles.infoRow}>

              <View style={styles.infoIcon}>

                <ShieldCheck
                  size={25}
                  color={C.primary}
                />

              </View>

              <View style={styles.infoContent}>

                <Text style={styles.infoValue}>
                  Historial de calidad
                </Text>

                <Text style={styles.description}>
                  Consulta las inspecciones,
                  observaciones y evidencias
                  fotográficas del pedido.
                </Text>

              </View>

            </View>

            <Pressable
              disabled={isSaving}
              accessibilityRole="button"
              accessibilityLabel="Ver historial de inspecciones"
              onPress={() =>
                router.push({
                  pathname: TEXTILFLOW_ROUTES.inspections,
                  params: {
                    id: currentTask.id,
                  },
                })
              }
              style={({ pressed }) => [
                styles.primaryButton,
                pressed && styles.pressed,
                isSaving && styles.disabled,
              ]}
            >

              <History
                size={21}
                color="#FFFFFF"
              />

              <Text style={styles.primaryText}>
                Ver historial de inspecciones
              </Text>

              <ArrowRight
                size={20}
                color="#FFFFFF"
              />

            </Pressable>

          </View>

          {/* HISTORIAL DE ACTIVIDAD */}

          <View style={styles.historyHeader}>
            <History
              size={22}
              color={C.primary}
            />

            <Text style={styles.sectionTitle}>
              {currentTask.source === 'remote' ? 'Actividad del pedido' : 'Historial de actividad'}
            </Text>
          </View>

          <View style={styles.card}>

            {currentTask.source === 'remote' ? (
              currentTask.orderId ? (
                <RemoteOrderHistory
                  key={currentTask.id}
                  operatorId={currentTask.operatorId}
                  taskId={currentTask.id}
                  orderId={currentTask.orderId}
                />
              ) : (
                <Text>
                  Identificador de pedido no disponible.
                </Text>
              )
            ) : history.length === 0 ? (
              <Text style={styles.description}>
                Todavía no existen cambios
                registrados.
              </Text>
            ) : (
              history.map((item) => (
                <View
                  key={item.id}
                  style={styles.historyItem}
                >

                  <CheckCircle2
                    size={21}
                    color={C.accent}
                  />

                  <View style={styles.historyInfo}>

                    <Text style={styles.historyTitle}>
                      {STATUS_LABELS[
                        item.previousStatus
                      ]}
                      {' → '}
                      {STATUS_LABELS[
                        item.newStatus
                      ]}
                    </Text>

                    <Text style={styles.caption}>
                      {item.operatorName}
                    </Text>

                    <Text style={styles.caption}>
                      {new Date(
                        item.createdAt
                      ).toLocaleString('es-BO')}
                    </Text>

                    {item.observation !== '' && (
                      <Text style={styles.description}>
                        {item.observation}
                      </Text>
                    )}

                  </View>

                </View>
              ))
            )}

          </View>

          {/* PIE DE PÁGINA */}

          <Text style={styles.footer}>
            Textilflow · Hecho para que todo fluya.
          </Text>

        </ScrollView>

        {/* MODAL DE CONFIRMACIÓN */}

        <Modal
          visible={confirm}
          transparent
          animationType="fade"
          onRequestClose={() => setConfirm(false)}
        >
          <View style={styles.overlay}>
            <View style={styles.modal}>

              <View style={styles.progressHeader}>
                <Text style={styles.sectionTitle}>
                  Confirmar cambio
                </Text>

                <Pressable
                  onPress={() => setConfirm(false)}
                  accessibilityLabel="Cerrar confirmación"
                >
                  <X
                    size={24}
                    color={C.primary}
                  />
                </Pressable>
              </View>

              <Text style={styles.description}>
                El pedido cambiará al estado:
              </Text>

              <Text style={styles.infoValue}>
                {nextStatus
                  ? STATUS_LABELS[nextStatus]
                  : ''}
              </Text>

              <Text style={styles.caption}>
                El cambio quedará registrado
                en el historial.
              </Text>

              <Pressable
                style={styles.primaryButton}
                disabled={isSaving}
                onPress={() => void handleUpdate()}
              >
                <Text style={styles.primaryText}>
                  Confirmar actualización
                </Text>
              </Pressable>

              <Pressable
                style={styles.secondaryButton}
                onPress={() => setConfirm(false)}
              >
                <Text style={styles.secondaryText}>
                  Cancelar
                </Text>
              </Pressable>

            </View>
          </View>
        </Modal>

      </View>
    </SafeAreaView>
  );
}

// ==========================================
// COMPONENTE DE INFORMACIÓN
// ==========================================

function InfoRow({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof User;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.infoRow}>

      <View style={styles.infoIcon}>
        <Icon
          size={22}
          color={C.primary}
          strokeWidth={1.7}
        />
      </View>

      <View style={styles.infoContent}>

        <Text style={styles.caption}>
          {label}
        </Text>

        <Text style={styles.infoValue}>
          {value}
        </Text>

      </View>

    </View>
  );
}

// ==========================================
// ESTILOS
// ==========================================

const styles = StyleSheet.create({

  safeArea: {
    flex: 1,
    backgroundColor: '#F3F5EF',
  },

  shell: {
    flex: 1,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },

  center: {
    flex: 1,
    backgroundColor: '#F3F5EF',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 25,
    gap: 18,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.surface,
    padding: 18,
    gap: 13,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },

  backButton: {
    width: 43,
    height: 43,
    borderRadius: 14,
    backgroundColor: '#E8EEE3',
    alignItems: 'center',
    justifyContent: 'center',
  },

  brand: {
    fontFamily: F.extraBold,
    fontSize: 16,
    color: C.primary,
  },

  caption: {
    fontFamily: F.medium,
    fontSize: 11,
    lineHeight: 17,
    color: C.secondary,
  },

  content: {
    padding: 20,
    paddingTop: 26,
    paddingBottom: 35,
    gap: 20,
  },

  eyebrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  dot: {
    width: 7,
    height: 7,
    borderRadius: 5,
    backgroundColor: C.accent,
  },

  eyebrowText: {
    fontFamily: F.bold,
    fontSize: 10,
    letterSpacing: 1.4,
    color: C.secondary,
  },

  hero: {
    backgroundColor: C.primary,
    borderRadius: 20,
    padding: 24,
    gap: 13,
  },

  heroCode: {
    fontFamily: F.bold,
    fontSize: 11,
    letterSpacing: 0.6,
    color: '#D8E8CE',
  },

  heroTitle: {
    fontFamily: F.extraBold,
    fontSize: 30,
    lineHeight: 37,
    color: '#FFFFFF',
  },

  heroDescription: {
    fontFamily: F.medium,
    fontSize: 13,
    color: '#DCE8EB',
  },

  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },

  statusBadge: {
    backgroundColor: '#D8E8CE',
    borderRadius: 8,
    padding: 8,
  },

  priorityBadge: {
    backgroundColor: '#F2EBD8',
    borderRadius: 8,
    padding: 8,
  },

  badgeText: {
    fontFamily: F.bold,
    fontSize: 11,
    color: C.primary,
  },

  sectionTitle: {
    fontFamily: F.extraBold,
    fontSize: 19,
    color: C.primary,
    flexShrink: 1,
  },

  description: {
    fontFamily: F.medium,
    fontSize: 13,
    lineHeight: 21,
    color: C.secondary,
  },

  card: {
    backgroundColor: C.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: C.border,
    padding: 18,
    gap: 18,
  },

  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },

  infoIcon: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#E8EEE3',
    alignItems: 'center',
    justifyContent: 'center',
  },

  infoContent: {
    flex: 1,
    gap: 5,
  },

  infoValue: {
    fontFamily: F.bold,
    fontSize: 15,
    color: C.primary,
  },

  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },

  percentage: {
    fontFamily: F.extraBold,
    fontSize: 26,
    color: C.primary,
  },

  progressTrack: {
    height: 10,
    borderRadius: 10,
    backgroundColor: '#E1E9DC',
    overflow: 'hidden',
  },

  progressFill: {
    height: 10,
    borderRadius: 10,
    backgroundColor: C.accent,
  },

  timeline: {
    paddingTop: 6,
  },

  stageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    minHeight: 35,
  },

  stageText: {
    fontFamily: F.medium,
    fontSize: 14,
    color: C.secondary,
  },

  activeStage: {
    fontFamily: F.extraBold,
    color: C.primary,
  },

  stageCaption: {
    fontFamily: F.medium,
    fontSize: 10,
    color: C.accent,
  },

  timelineLine: {
    width: 2,
    height: 22,
    backgroundColor: '#D8E8CE',
    marginLeft: 12,
  },

  actionSection: {
    gap: 12,
  },

  input: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 13,
    padding: 15,
    minHeight: 110,
    fontFamily: F.medium,
    fontSize: 13,
    color: C.primary,
  },

  primaryButton: {
    backgroundColor: C.primary,
    borderRadius: 13,
    minHeight: 54,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },

  primaryText: {
    fontFamily: F.bold,
    fontSize: 13,
    color: '#FFFFFF',
    flexShrink: 1,
    textAlign: 'center',
  },

  secondaryButton: {
    backgroundColor: '#E8EEE3',
    borderRadius: 13,
    padding: 15,
    alignItems: 'center',
  },

  secondaryText: {
    fontFamily: F.bold,
    fontSize: 13,
    color: C.primary,
  },

  qualityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F2EBD8',
    borderRadius: 15,
    padding: 18,
    gap: 13,
  },

  successCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#D8E8CE',
    borderRadius: 13,
    padding: 15,
    gap: 10,
  },

  successText: {
    flex: 1,
    fontFamily: F.semibold,
    fontSize: 12,
    color: '#52775C',
  },

  errorCard: {
    backgroundColor: '#F4E3DF',
    borderRadius: 13,
    padding: 15,
  },

  errorText: {
    fontFamily: F.medium,
    fontSize: 12,
    lineHeight: 19,
    color: '#A64E45',
  },

  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  historyItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingBottom: 13,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },

  historyInfo: {
    flex: 1,
    gap: 5,
  },

  historyTitle: {
    fontFamily: F.bold,
    fontSize: 13,
    color: C.primary,
  },

  footer: {
    fontFamily: F.medium,
    fontSize: 11,
    color: C.secondary,
    paddingVertical: 15,
  },

  overlay: {
    flex: 1,
    backgroundColor: 'rgba(17,39,46,0.48)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },

  modal: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: C.surface,
    borderRadius: 22,
    padding: 23,
    gap: 17,
  },

  pressed: {
    opacity: 0.85,
  },

  disabled: {
    opacity: 0.6,
  },

});
