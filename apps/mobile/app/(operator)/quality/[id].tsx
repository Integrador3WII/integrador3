import { ROUTES as TEXTILFLOW_ROUTES } from '../../../src/navigation/routes';


import { useState, useRef, useEffect } from 'react';

import {
  View,
  Text,
  TextInput,
  ScrollView,
  Pressable,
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
  CheckCircle2,
  XCircle,
  ShieldCheck,
  Camera,
  ClipboardCheck,
  History,
  AlertCircle,
  Clock,
  X,
} from 'lucide-react-native';

import {
  useTasks,
} from '../../../src/context/TaskContext';

import {
  getProgress,
} from '../../../src/services/task.service';

import {
  MAX_QUALITY_OBSERVATION,
} from '../../../src/services/quality.service';

import {
  STATUS_LABELS,
} from '../../../src/types/task';

import type {
  QualityResult,
  QualityInspection,
} from '../../../src/types/quality';

// COLORES DE TEXTILFLOW

import QualityEvidencePicker from
  '../../../src/components/operator/QualityEvidencePicker';

import {
  removeEvidence,
  validateEvidenceList,
} from '../../../src/services/evidence.service';

import type {
  QualityEvidence,
} from '../../../src/types/quality';

const C = {
  primary: '#1D4352',
  background: '#F3F5EF',
  surface: '#FAFBF5',
  secondary: '#65736F',
  accent: '#80A58F',
  green: '#D8E8CE',
  blue: '#E5F0F3',
  border: '#DDE3D9',
  white: '#FFFFFF',
  danger: '#A64E45',
  dangerLight: '#F5E7E2',
  warning: '#F2EBD8',
  success: '#52775C',
};

// TIPOGRAFÍA

const F = {
  regular: 'Manrope_400Regular',
  medium: 'Manrope_500Medium',
  semibold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  extraBold: 'Manrope_800ExtraBold',
};

export default function QualityScreen() {
  const router = useRouter();

  const params = useLocalSearchParams<{
    id: string;
  }>();

  const id = params.id;

  const {
    getTask,
    getInspections,
    submitInspection,
    isLoading,
    isSaving,
    error: contextError,
    reload,
  } = useTasks();

  // ESTADOS DEL FORMULARIO

  const [result, setResult] =
    useState<QualityResult | null>(null);

  const [observation, setObservation] =
    useState('');

  const [error, setError] =
    useState('');

  const [savedInspection, setSavedInspection] =
    useState<QualityInspection | null>(null);

  const [confirmVisible, setConfirmVisible] =
    useState(false);

  // OBTENER PEDIDO

  // EVIDENCIAS FOTOGRÁFICAS

  const [evidence, setEvidence] =
    useState<QualityEvidence[]>([]);

  const [evidenceBusy, setEvidenceBusy] =
    useState(false);

  const evidenceRef =
    useRef<QualityEvidence[]>([]);

  const evidenceBusyRef =
    useRef(false);

  const submittingRef =
    useRef(false);

  const mountedRef =
    useRef(true);

  function handleEvidenceChange(
    items: QualityEvidence[]
  ) {
    evidenceRef.current = items;

    if (mountedRef.current) {
      setEvidence(items);
      setError('');
    }
  }

  function handleEvidenceBusy(
    busy: boolean
  ) {
    evidenceBusyRef.current = busy;

    if (mountedRef.current) {
      setEvidenceBusy(busy);
    }
  }

  async function discardDraftEvidence() {

    const items = evidenceRef.current;

    evidenceRef.current = [];

    if (mountedRef.current) {
      setEvidence([]);
    }

    const results =
      await Promise.allSettled(
        items.map((item) =>
          removeEvidence(item)
        )
      );

    for (const result of results) {
      if (result.status === 'rejected') {
        console.warn(
          'No se pudo limpiar una evidencia:',
          result.reason
        );
      }
    }
  }

  useEffect(() => {

    mountedRef.current = true;

    return () => {

      mountedRef.current = false;

      if (!submittingRef.current) {
        void discardDraftEvidence();
      }
    };

  }, []);

  const formBusy =
    isSaving || evidenceBusy;

  const task = getTask(id);

  const inspections =
    getInspections(id);

  // NAVEGACIÓN

  function goBack() {

    if (
      submittingRef.current ||
      evidenceBusyRef.current ||
      isSaving
    ) {
      return;
    }

    router.replace({
      pathname: TEXTILFLOW_ROUTES.orderDetail,
      params: { id },
    });
  }

  function goToTasks() {

    if (
      submittingRef.current ||
      evidenceBusyRef.current ||
      isSaving
    ) {
      return;
    }

    router.replace(TEXTILFLOW_ROUTES.tasks);
  }

  // SELECCIONAR RESULTADO

  function selectResult(
    value: QualityResult
  ) {
    setResult(value);
    setError('');
  }

  // VALIDAR FORMULARIO

  function validateForm(): boolean {
    setError('');

    if (!task) {
      setError(
        'Pedido no disponible.'
      );

      return false;
    }

    if (task.status !== 'review') {
      setError(
        'El pedido ya no se encuentra en revisión.'
      );

      return false;
    }

    if (!result) {
      setError(
        'Selecciona el resultado de la inspección.'
      );

      return false;
    }

    if (
      result === 'rejected' &&
      !observation.trim()
    ) {
      setError(
        'Debes indicar el motivo del rechazo.'
      );

      return false;
    }

    if (
      observation.trim().length >
      MAX_QUALITY_OBSERVATION
    ) {
      setError(
        'La observación no puede superar los 500 caracteres.'
      );

      return false;
    }

    if (evidenceBusyRef.current) {

      setError(
        'Espera a que termine el procesamiento de la fotografía.'
      );

      return false;
    }

    try {

      validateEvidenceList(
        evidenceRef.current
      );

    } catch (err) {

      setError(
        err instanceof Error
          ? err.message
          : 'Las evidencias no son válidas.'
      );

      return false;
    }

    return true;
  }

  // ABRIR CONFIRMACIÓN

  function handleSubmit() {
    if (
      isSaving ||
      submittingRef.current ||
      evidenceBusyRef.current
    ) {
      return;
    }

    if (!validateForm()) {
      return;
    }

    setConfirmVisible(true);
  }

  // GUARDAR INSPECCIÓN

  async function handleConfirm() {
    if (
      isSaving ||
      submittingRef.current ||
      evidenceBusyRef.current ||
      !result
    ) {
      return;
    }

    setConfirmVisible(false);

    if (!validateForm()) {
      return;
    }

    submittingRef.current = true;

    try {

      const inspection =
        await submitInspection(
          id,
          result,
          observation.trim(),
          [...evidenceRef.current]
        );

      // Las evidencias ya pertenecen a una
      // inspección guardada correctamente.
      // No debemos eliminar sus archivos.

      evidenceRef.current = [];

      if (mountedRef.current) {

        setEvidence([]);

        setSavedInspection(inspection);

        setObservation('');

        setError('');
      }

    } catch (err) {

      if (mountedRef.current) {

        setError(
          err instanceof Error
            ? err.message
            : 'No se pudo registrar la inspección.'
        );

      } else {

        await discardDraftEvidence();
      }

    } finally {

      submittingRef.current = false;
    }
  }

  // PANTALLA DE CARGA

  if (isLoading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.center}>
          <ActivityIndicator
            size="large"
            color={C.primary}
          />

          <Text style={styles.description}>
            Cargando información del pedido...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  // ERROR DE CARGA

  if (contextError) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.center}>
          <AlertCircle
            size={45}
            color={C.danger}
          />

          <Text style={styles.sectionTitle}>
            No se pudo cargar el pedido
          </Text>

          <Text style={styles.centerText}>
            {contextError}
          </Text>

          <Pressable
            style={styles.primaryButton}
            onPress={() => void reload()}
          >
            <Text style={styles.primaryText}>
              Reintentar
            </Text>
          </Pressable>

          <Pressable onPress={goToTasks}>
            <Text style={styles.link}>
              Volver a mis tareas
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  // PEDIDO NO AUTORIZADO

  if (!task) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.center}>
          <ShieldCheck
            size={48}
            color={C.primary}
          />

          <Text style={styles.sectionTitle}>
            Pedido no disponible
          </Text>

          <Text style={styles.centerText}>
            El pedido no existe o no está
            asignado a tu cuenta.
          </Text>

          <Pressable
            style={styles.primaryButton}
            onPress={goToTasks}
          >
            <Text style={styles.primaryText}>
              Volver a mis tareas
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const progress =
    getProgress(task.status);

  const canInspect =
    task.status === 'review' &&
    !savedInspection;

  return (
    <SafeAreaView style={styles.safeArea}>

      {/* ENCABEZADO */}

      <View style={styles.header}>
        <View style={styles.headerContent}>

          <Pressable
            onPress={goBack}
            disabled={formBusy}
            style={styles.backButton}
            accessibilityLabel="Volver al pedido"
          >
            <ArrowLeft
              size={22}
              color={C.primary}
            />
          </Pressable>

          <View style={{ flex: 1 }}>
            <Text style={styles.brand}>
              textilflow.
            </Text>

            <Text style={styles.breadcrumb}>
              Mi espacio / Control de calidad
            </Text>
          </View>

          <View style={styles.headerIcon}>
            <ShieldCheck
              size={24}
              color={C.primary}
            />
          </View>

        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={
          styles.scrollContent
        }
      >

        <View style={styles.container}>

          {/* TÍTULO */}

          <View style={styles.introduction}>
            <Text style={styles.eyebrow}>
              INSPECCIÓN DE PRODUCCIÓN
            </Text>

            <Text style={styles.title}>
              Control de calidad
            </Text>

            <Text style={styles.description}>
              Verifica que el pedido cumpla
              los requisitos de calidad antes
              de finalizarlo.
            </Text>
          </View>

          {/* INFORMACIÓN DEL PEDIDO */}

          <View style={styles.hero}>

            <View style={styles.heroTop}>
              <Text style={styles.heroCode}>
                {task.code}
              </Text>

              <View style={styles.heroIcon}>
                <ClipboardCheck
                  size={24}
                  color={C.green}
                />
              </View>
            </View>

            <Text style={styles.heroTitle}>
              {task.title}
            </Text>

            <Text style={styles.heroDescription}>
              {task.customer} · {task.quantity} unidades
            </Text>

            <View style={styles.heroDivider} />

            <View style={styles.progressHeader}>
              <View style={styles.heroStatus}>
                <Clock
                  size={16}
                  color={C.green}
                />

                <Text style={styles.heroStatusText}>
                  {STATUS_LABELS[task.status]}
                </Text>
              </View>

              <Text style={styles.progressValue}>
                {progress}%
              </Text>
            </View>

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

          </View>

          {/* INSPECCIÓN GUARDADA */}

          {savedInspection && (
            <View
              style={[
                styles.feedback,
                savedInspection.result ===
                  'approved'
                  ? styles.successFeedback
                  : styles.rejectedFeedback,
              ]}
            >

              {savedInspection.result ===
              'approved' ? (
                <CheckCircle2
                  size={28}
                  color={C.success}
                />
              ) : (
                <XCircle
                  size={28}
                  color={C.danger}
                />
              )}

              <View style={{ flex: 1 }}>
                <Text style={styles.feedbackTitle}>
                  {savedInspection.result ===
                  'approved'
                    ? 'Pedido aprobado correctamente'
                    : 'Rechazo registrado correctamente'}
                </Text>

                <Text style={styles.description}>
                  {savedInspection.result ===
                  'approved'
                    ? 'El pedido ha sido finalizado.'
                    : 'El pedido regresó a producción para su corrección.'}
                </Text>
              </View>

            </View>
          )}

          {/* FORMULARIO DE INSPECCIÓN */}

          {canInspect && (
            <>

              <View style={styles.card}>

                <Text style={styles.sectionTitle}>
                  Resultado de inspección
                </Text>

                <Text style={styles.description}>
                  Selecciona el resultado de
                  la evaluación del pedido.
                </Text>

                <View style={styles.options}>

                  {/* APROBADO */}

                  <Pressable
                    disabled={formBusy}
                    onPress={() =>
                      selectResult('approved')
                    }
                    accessibilityRole="radio"
                    accessibilityState={{
                      checked:
                        result === 'approved',
                    }}
                    style={[
                      styles.option,
                      result === 'approved' &&
                        styles.approvedOption,
                    ]}
                  >

                    <CheckCircle2
                      size={34}
                      color={C.success}
                    />

                    <Text style={styles.optionTitle}>
                      Aprobado
                    </Text>

                    <Text style={styles.optionDescription}>
                      Cumple los requisitos
                    </Text>

                    <View
                      style={[
                        styles.radio,
                        result === 'approved' &&
                          styles.radioSelected,
                      ]}
                    >
                      {result === 'approved' && (
                        <View
                          style={styles.radioDot}
                        />
                      )}
                    </View>

                  </Pressable>

                  {/* RECHAZADO */}

                  <Pressable
                    disabled={formBusy}
                    onPress={() =>
                      selectResult('rejected')
                    }
                    accessibilityRole="radio"
                    accessibilityState={{
                      checked:
                        result === 'rejected',
                    }}
                    style={[
                      styles.option,
                      result === 'rejected' &&
                        styles.rejectedOption,
                    ]}
                  >

                    <XCircle
                      size={34}
                      color={C.danger}
                    />

                    <Text style={styles.optionTitle}>
                      Rechazado
                    </Text>

                    <Text style={styles.optionDescription}>
                      Requiere correcciones
                    </Text>

                    <View
                      style={[
                        styles.radio,
                        result === 'rejected' &&
                          styles.radioRejected,
                      ]}
                    >
                      {result === 'rejected' && (
                        <View
                          style={styles.radioDangerDot}
                        />
                      )}
                    </View>

                  </Pressable>

                </View>

                {/* OBSERVACIONES */}

                <Text style={styles.label}>
                  {result === 'rejected'
                    ? 'Motivo del rechazo *'
                    : 'Observaciones (opcional)'}
                </Text>

                <TextInput
          accessibilityLabel="Observaciones de control de calidad"
                  value={observation}
                  editable={!formBusy}
                  onChangeText={(value) => {
                    setObservation(value);
                    setError('');
                  }}
                  multiline
                  maxLength={
                    MAX_QUALITY_OBSERVATION
                  }
                  textAlignVertical="top"
                  placeholder={
                    result === 'rejected'
                      ? 'Describe los defectos encontrados...'
                      : 'Describe el resultado de la inspección...'
                  }
                  placeholderTextColor="#89958D"
                  style={styles.textarea}
                />

                <Text style={styles.counter}>
                  {observation.length}/
                  {MAX_QUALITY_OBSERVATION}
                  {' caracteres'}
                </Text>

              </View>

              {/* EVIDENCIAS FOTOGRÁFICAS */}

              <View style={styles.card}>

                <QualityEvidencePicker
                  evidence={evidence}
                  onChange={handleEvidenceChange}
                  disabled={
                    isSaving || confirmVisible
                  }
                  onBusyChange={handleEvidenceBusy}
                />

              </View>

              {/* INFORMACIÓN DEL RESULTADO */}

              {result && (
                <View
                  style={[
                    styles.feedback,
                    result === 'approved'
                      ? styles.successFeedback
                      : styles.warningFeedback,
                  ]}
                >

                  <ShieldCheck
                    size={25}
                    color={C.primary}
                  />

                  <View style={{ flex: 1 }}>
                    <Text style={styles.feedbackTitle}>
                      {result === 'approved'
                        ? 'Finalización del pedido'
                        : 'Corrección del pedido'}
                    </Text>

                    <Text style={styles.description}>
                      {result === 'approved'
                        ? 'El pedido pasará a Finalizado después de registrar la aprobación.'
                        : 'El pedido regresará a producción para corregir los defectos encontrados.'}
                    </Text>
                  </View>

                </View>
              )}

              {/* ERRORES */}

              {error !== '' && (
                <View
                  accessibilityLiveRegion="polite"
                  style={[
                    styles.feedback,
                    styles.rejectedFeedback,
                  ]}
                >
                  <AlertCircle
                    size={24}
                    color={C.danger}
                  />

                  <Text style={styles.errorText}>
                    {error}
                  </Text>
                </View>
              )}

              {/* REGISTRAR INSPECCIÓN */}

              <Pressable
                disabled={formBusy}
                onPress={handleSubmit}
                style={({ pressed }) => [
                  styles.primaryButton,
                  pressed && styles.pressed,
                  formBusy && styles.disabled,
                ]}
              >

                {isSaving ? (
                  <ActivityIndicator
                    color={C.white}
                  />
                ) : (
                  <ClipboardCheck
                    size={21}
                    color={C.white}
                  />
                )}

                <Text style={styles.primaryText}>
                  {isSaving
                    ? 'Guardando inspección...'
                    : 'Registrar inspección'}
                </Text>

                {!isSaving && (
                  <ArrowRight
                    size={20}
                    color={C.white}
                  />
                )}

              </Pressable>

            </>
          )}

          {/* PEDIDO FUERA DE REVISIÓN */}

          {!canInspect && !savedInspection && (
            <View
              style={[
                styles.feedback,
                styles.warningFeedback,
              ]}
            >
              <ShieldCheck
                size={25}
                color={C.primary}
              />

              <View style={{ flex: 1 }}>
                <Text style={styles.feedbackTitle}>
                  Inspección no disponible
                </Text>

                <Text style={styles.description}>
                  Solo se pueden registrar
                  inspecciones cuando el pedido
                  está en revisión.
                </Text>
              </View>
            </View>
          )}

          {/* HISTORIAL DE INSPECCIONES */}

          <View style={styles.historyHeader}>
            <History
              size={23}
              color={C.primary}
            />

            <Text style={styles.sectionTitle}>
              Historial de inspecciones
            </Text>
          </View>

          {inspections.length === 0 ? (
            <View style={styles.emptyCard}>

              <History
                size={30}
                color={C.accent}
              />

              <Text style={styles.optionTitle}>
                Sin inspecciones
              </Text>

              <Text style={styles.centerText}>
                Las inspecciones registradas
                aparecerán en esta sección.
              </Text>

            </View>
          ) : (
            inspections.map((inspection) => (
              <InspectionCard
                key={inspection.id}
                inspection={inspection}
              />
            ))
          )}

          {/* REGRESAR AL PEDIDO */}

          <Pressable
            disabled={formBusy}
            onPress={goBack}
            style={styles.secondaryButton}
          >
            <ArrowLeft
              size={19}
              color={C.primary}
            />

            <Text style={styles.secondaryText}>
              Volver al detalle del pedido
            </Text>
          </Pressable>

          {/* PIE DE PÁGINA */}

          <View style={styles.footer}>
            <Text style={styles.brand}>
              textilflow.
            </Text>

            <Text style={styles.description}>
              Calidad en cada etapa.
            </Text>
          </View>

        </View>
      </ScrollView>

      {/* MODAL DE CONFIRMACIÓN */}

      <Modal
        visible={confirmVisible}
        transparent
        animationType="fade"
        onRequestClose={() =>
          setConfirmVisible(false)
        }
      >

        <View style={styles.modalOverlay}>

          <View style={styles.modalCard}>

            <View style={styles.modalHeader}>

              <Text style={styles.sectionTitle}>
                Confirmar inspección
              </Text>

              <Pressable
                accessibilityLabel="Cerrar confirmación"
                onPress={() =>
                  setConfirmVisible(false)
                }
              >
                <X
                  size={23}
                  color={C.secondary}
                />
              </Pressable>

            </View>

            <View
              style={[
                styles.modalIcon,
                result === 'rejected' &&
                  styles.rejectedOption,
              ]}
            >

              {result === 'approved' ? (
                <CheckCircle2
                  size={42}
                  color={C.success}
                />
              ) : (
                <XCircle
                  size={42}
                  color={C.danger}
                />
              )}

            </View>

            <View style={styles.evidenceCount}>

              <Camera
                size={18}
                color={C.primary}
              />

              <Text style={styles.smallText}>
                Fotografías adjuntas: {evidence.length}
              </Text>

            </View>

            <Text style={styles.modalTitle}>
              {result === 'approved'
                ? '¿Aprobar este pedido?'
                : '¿Rechazar este pedido?'}
            </Text>

            <Text style={styles.centerText}>
              {result === 'approved'
                ? 'Se registrará la inspección y el pedido quedará finalizado.'
                : 'Se registrará el motivo del rechazo y el pedido regresará a producción.'}
            </Text>

            <Pressable
              disabled={formBusy}
              onPress={() =>
                void handleConfirm()
              }
              style={[
                styles.primaryButton,
                result === 'rejected' &&
                  styles.dangerButton,
              ]}
            >
              <Text style={styles.primaryText}>
                {result === 'approved'
                  ? 'Confirmar aprobación'
                  : 'Confirmar rechazo'}
              </Text>
            </Pressable>

            <Pressable
              style={styles.secondaryButton}
              onPress={() =>
                setConfirmVisible(false)
              }
            >
              <Text style={styles.secondaryText}>
                Cancelar
              </Text>
            </Pressable>

          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
}

// COMPONENTE DEL HISTORIAL

function InspectionCard({
  inspection,
}: {
  inspection: QualityInspection;
}) {
  const approved =
    inspection.result === 'approved';

  return (
    <View style={styles.inspectionCard}>

      <View style={styles.inspectionHeader}>

        <View
          style={[
            styles.inspectionIcon,
            {
              backgroundColor: approved
                ? C.green
                : C.dangerLight,
            },
          ]}
        >
          {approved ? (
            <CheckCircle2
              size={23}
              color={C.success}
            />
          ) : (
            <XCircle
              size={23}
              color={C.danger}
            />
          )}
        </View>

        <View style={{ flex: 1 }}>

          <Text style={styles.optionTitle}>
            {approved
              ? 'Inspección aprobada'
              : 'Inspección rechazada'}
          </Text>

          <Text style={styles.smallText}>
            {inspection.operatorName}
          </Text>

          <Text style={styles.smallText}>
            {new Date(
              inspection.createdAt
            ).toLocaleString('es-BO')}
          </Text>

        </View>

      </View>

      <View style={styles.inspectionDivider} />

      <Text style={styles.label}>
        Observaciones
      </Text>

      <Text style={styles.description}>
        {inspection.observation ||
          'Sin observaciones.'}
      </Text>

      {inspection.evidence.length > 0 && (

        <QualityEvidencePicker
          evidence={inspection.evidence}
          onChange={() => {}}
          readOnly
        />

      )}

      <View style={styles.evidenceCount}>
        <Camera
          size={15}
          color={C.secondary}
        />

        <Text style={styles.smallText}>
          {inspection.evidence.length}
          {' evidencias adjuntas'}
        </Text>
      </View>

    </View>
  );
}

// ESTILOS

const styles = StyleSheet.create({

  safeArea: {
    flex: 1,
    backgroundColor: C.background,
  },

  header: {
    backgroundColor: C.surface,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },

  headerContent: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },

  backButton: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: '#E8EEE3',
    alignItems: 'center',
    justifyContent: 'center',
  },

  headerIcon: {
    width: 43,
    height: 43,
    borderRadius: 13,
    backgroundColor: C.green,
    alignItems: 'center',
    justifyContent: 'center',
  },

  brand: {
    fontSize: 21,
    fontFamily: F.extraBold,
    color: C.primary,
    letterSpacing: -1,
  },

  breadcrumb: {
    fontSize: 11,
    fontFamily: F.medium,
    color: C.secondary,
  },

  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 24,
    paddingBottom: 35,
  },

  container: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    gap: 18,
  },

  introduction: {
    gap: 7,
  },

  eyebrow: {
    fontSize: 10,
    letterSpacing: 1.4,
    fontFamily: F.bold,
    color: C.accent,
  },

  title: {
    fontSize: 29,
    fontFamily: F.extraBold,
    color: C.primary,
    letterSpacing: -0.8,
  },

  description: {
    fontSize: 13,
    lineHeight: 21,
    fontFamily: F.regular,
    color: C.secondary,
  },

  hero: {
    backgroundColor: C.primary,
    borderRadius: 20,
    padding: 21,
    gap: 9,
  },

  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  heroCode: {
    fontSize: 12,
    fontFamily: F.bold,
    color: C.green,
  },

  heroIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#315967',
    alignItems: 'center',
    justifyContent: 'center',
  },

  heroTitle: {
    fontSize: 23,
    fontFamily: F.extraBold,
    color: C.white,
  },

  heroDescription: {
    fontSize: 13,
    fontFamily: F.medium,
    color: '#DCE8EB',
  },

  heroDivider: {
    height: 1,
    backgroundColor: '#41616C',
    marginVertical: 7,
  },

  progressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  heroStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },

  heroStatusText: {
    fontSize: 13,
    fontFamily: F.semibold,
    color: C.green,
  },

  progressValue: {
    fontSize: 27,
    fontFamily: F.extraBold,
    color: C.white,
  },

  progressTrack: {
    height: 8,
    borderRadius: 10,
    backgroundColor: '#315967',
    overflow: 'hidden',
  },

  progressFill: {
    height: '100%',
    borderRadius: 10,
    backgroundColor: C.green,
  },

  card: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 19,
    padding: 18,
    gap: 13,
  },

  sectionTitle: {
    fontSize: 19,
    fontFamily: F.extraBold,
    color: C.primary,
  },

  options: {
    flexDirection: 'row',
    gap: 10,
  },

  option: {
    flex: 1,
    minWidth: 0,
    backgroundColor: C.background,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 15,
    paddingHorizontal: 8,
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },

  approvedOption: {
    backgroundColor: C.green,
    borderColor: C.accent,
  },

  rejectedOption: {
    backgroundColor: C.dangerLight,
    borderColor: C.danger,
  },

  optionTitle: {
    fontSize: 14,
    fontFamily: F.bold,
    color: C.primary,
  },

  optionDescription: {
    fontSize: 11,
    lineHeight: 17,
    fontFamily: F.medium,
    color: C.secondary,
    textAlign: 'center',
  },

  radio: {
    width: 19,
    height: 19,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#B7C5BC',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 3,
  },

  radioSelected: {
    borderColor: C.success,
  },

  radioRejected: {
    borderColor: C.danger,
  },

  radioDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: C.success,
  },

  radioDangerDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: C.danger,
  },

  label: {
    fontSize: 13,
    fontFamily: F.bold,
    color: C.primary,
  },

  textarea: {
    minHeight: 120,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 13,
    backgroundColor: C.background,
    padding: 14,
    fontSize: 13,
    lineHeight: 21,
    fontFamily: F.regular,
    color: C.primary,
  },

  counter: {
    textAlign: 'right',
    fontSize: 11,
    fontFamily: F.medium,
    color: C.secondary,
  },

  evidenceBox: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#C5D2C8',
    borderRadius: 15,
    backgroundColor: C.background,
    padding: 23,
    alignItems: 'center',
    gap: 8,
  },

  cameraIcon: {
    width: 60,
    height: 60,
    borderRadius: 17,
    backgroundColor: '#E8EEE3',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 3,
  },

  feedback: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: 14,
    padding: 16,
    gap: 12,
  },

  successFeedback: {
    backgroundColor: C.green,
  },

  warningFeedback: {
    backgroundColor: C.warning,
  },

  rejectedFeedback: {
    backgroundColor: C.dangerLight,
  },

  feedbackTitle: {
    fontSize: 14,
    fontFamily: F.bold,
    color: C.primary,
    marginBottom: 4,
  },

  errorText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 20,
    fontFamily: F.semibold,
    color: C.danger,
  },

  primaryButton: {
    backgroundColor: C.primary,
    minHeight: 55,
    borderRadius: 13,
    paddingHorizontal: 16,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },

  primaryText: {
    fontSize: 14,
    fontFamily: F.extraBold,
    color: C.white,
    textAlign: 'center',
  },

  secondaryButton: {
    minHeight: 49,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 13,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },

  secondaryText: {
    fontSize: 13,
    fontFamily: F.bold,
    color: C.primary,
    textAlign: 'center',
  },

  dangerButton: {
    backgroundColor: C.danger,
  },

  pressed: {
    opacity: 0.8,
  },

  disabled: {
    opacity: 0.55,
  },

  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 5,
  },

  emptyCard: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 17,
    padding: 24,
    alignItems: 'center',
    gap: 10,
  },

  inspectionCard: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 17,
    padding: 16,
    gap: 10,
  },

  inspectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },

  inspectionIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  inspectionDivider: {
    height: 1,
    backgroundColor: C.border,
  },

  smallText: {
    fontSize: 11,
    lineHeight: 19,
    fontFamily: F.medium,
    color: C.secondary,
  },

  evidenceCount: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 3,
  },

  footer: {
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingTop: 20,
    marginTop: 5,
    gap: 5,
  },

  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 25,
    gap: 16,
  },

  centerText: {
    fontSize: 13,
    lineHeight: 21,
    fontFamily: F.regular,
    color: C.secondary,
    textAlign: 'center',
  },

  link: {
    fontSize: 13,
    fontFamily: F.bold,
    color: C.primary,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(20,40,40,0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 22,
  },

  modalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: C.surface,
    borderRadius: 23,
    padding: 22,
    gap: 16,
  },

  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },

  modalIcon: {
    width: 80,
    height: 80,
    borderRadius: 24,
    backgroundColor: C.green,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },

  modalTitle: {
    fontSize: 20,
    fontFamily: F.extraBold,
    color: C.primary,
    textAlign: 'center',
  },

});
