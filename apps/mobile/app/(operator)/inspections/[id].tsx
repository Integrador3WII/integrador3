import { getTaskStatusLabel } from '../../../src/services/task-display.service';
import { ROUTES as TEXTILFLOW_ROUTES } from '../../../src/navigation/routes';

import { getInitials } from '../../../src/utils/getInitials';

import { useState } from 'react';

import {
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';

import {
  useRouter,
  useLocalSearchParams,
} from 'expo-router';

import { SafeAreaView } from
  'react-native-safe-area-context';

import {
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  ClipboardCheck,
  Clock3,
  AlertCircle,
  CheckCircle2,
  History,
  Lock,
  RefreshCw,
  Package,
  Images,
} from 'lucide-react-native';

import { useAuth } from
  '../../../src/context/AuthContext';

import { useTasks } from
  '../../../src/context/TaskContext';

import InspectionCard from
  '../../../src/components/operator/InspectionCard';

import { STATUS_LABELS } from
  '../../../src/types/task';

import type { QualityInspection } from
  '../../../src/types/quality';

// ==========================================
// COLORES
// ==========================================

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
  success: '#52775C',
};

const F = {
  medium: 'Manrope_500Medium',
  semibold: 'Manrope_600SemiBold',
  bold: 'Manrope_700Bold',
  extraBold: 'Manrope_800ExtraBold',
};

// ==========================================
// TIPOS Y FILTROS
// ==========================================

type InspectionFilter =
  | 'all'
  | 'pending'
  | 'approved'
  | 'rejected';

const FILTERS: {
  id: InspectionFilter;
  label: string;
}[] = [
  {
    id: 'all',
    label: 'Todas',
  },
  {
    id: 'pending',
    label: 'Pendientes',
  },
  {
    id: 'approved',
    label: 'Aprobadas',
  },
  {
    id: 'rejected',
    label: 'Rechazadas',
  },
];

// ==========================================
// PANTALLA PRINCIPAL
// ==========================================

export default function InspectionsScreen() {

  const router = useRouter();

  const params = useLocalSearchParams<{
    id: string;
  }>();

  const id =
    typeof params.id === 'string'
      ? params.id
      : '';

  const { operator } = useAuth();

  const {
    getTask,
    getInspections,
    isLoading,
    error,
    reload,
  } = useTasks();

  const [filter, setFilter] =
    useState<InspectionFilter>('all');

  const [refreshing, setRefreshing] =
    useState(false);

  // ========================================
  // VALIDAR PEDIDO ASIGNADO
  // ========================================

  const foundTask = id
    ? getTask(id)
    : undefined;

  const task =
    operator &&
    operator.isActive &&
    foundTask?.operatorId === operator.id
      ? foundTask
      : undefined;

  // ========================================
  // OBTENER INSPECCIONES AUTORIZADAS
  // ========================================

  const inspections: QualityInspection[] =
    task && operator
      ? getInspections(task.id)
          .filter(
            (inspection) =>
              inspection.taskId === task.id &&
              inspection.operatorId === operator.id
          )
          .sort(
            (a, b) =>
              new Date(b.createdAt).getTime() -
              new Date(a.createdAt).getTime()
          )
      : [];

  // ========================================
  // ESTADÍSTICAS
  // ========================================

  const total = inspections.length;

  const pending = inspections.filter(
    inspection => inspection.result === 'pending'
  ).length;

  const approved = inspections.filter(
    (inspection) =>
      inspection.result === 'approved'
  ).length;

  const rejected = inspections.filter(
    (inspection) =>
      inspection.result === 'rejected'
  ).length;

  const evidenceTotal = inspections.reduce(
    (sum, inspection) =>
      sum + (inspection.evidence?.length ?? 0),
    0
  );

  const counts: Record<
    InspectionFilter,
    number
  > = {
    all: total,
    pending,
    approved,
    rejected,
  };

  // ========================================
  // FILTRAR INSPECCIONES
  // ========================================

  const filteredInspections =
    inspections.filter(
      (inspection) =>
        filter === 'all' ||
        inspection.result === filter
    );

  // ========================================
  // NAVEGACIÓN
  // ========================================

  function goBack() {

    if (task) {

      router.replace({
        pathname: TEXTILFLOW_ROUTES.orderDetail,
        params: {
          id: task.id,
        },
      });

      return;
    }

    router.replace(TEXTILFLOW_ROUTES.tasks);
  }

  function goToTasks() {

    router.replace(TEXTILFLOW_ROUTES.tasks);
  }

  // ========================================
  // ACTUALIZAR DATOS
  // ========================================

  async function handleRefresh() {

    if (refreshing) {
      return;
    }

    setRefreshing(true);

    try {

      await reload();

    } finally {

      setRefreshing(false);
    }
  }

  // ========================================
  // INTERFAZ
  // ========================================

  return (

    <SafeAreaView style={styles.safeArea}>

      <View style={styles.shell}>

        {/* ENCABEZADO */}

        <View style={styles.header}>

          <Pressable
            style={styles.backButton}
            onPress={goBack}
            accessibilityRole="button"
            accessibilityLabel="Volver al pedido"
          >

            <ArrowLeft
              size={23}
              color={C.primary}
            />

          </Pressable>

          <View style={styles.headerContent}>

            <Text style={styles.brand}>
              textilflow.
            </Text>

            <Text style={styles.breadcrumb}>
              Mi espacio / Historial de calidad
            </Text>

          </View>

          <View style={styles.avatar}>

            <Text style={styles.initials}>
              {getInitials(operator?.fullName ?? '')}
            </Text>

          </View>

        </View>

        {/* ESTADO DE CARGA */}

        {isLoading && !refreshing ? (

          <View style={styles.stateContainer}>

            <ActivityIndicator
              size="large"
              color={C.primary}
            />

            <Text style={styles.stateTitle}>
              Cargando inspecciones
            </Text>

            <Text style={styles.stateDescription}>
              Estamos recuperando el historial
              de calidad del pedido.
            </Text>

          </View>

        ) : error ? (

          /* ESTADO DE ERROR */

          <View style={styles.stateContainer}>

            <View style={styles.errorIcon}>

              <AlertCircle
                size={35}
                color={C.danger}
              />

            </View>

            <Text style={styles.stateTitle}>
              No se pudo cargar el historial
            </Text>

            <Text style={styles.stateDescription}>
              {error}
            </Text>

            <Pressable
              style={styles.primaryButton}
              onPress={() => void handleRefresh()}
              disabled={refreshing}
            >

              <RefreshCw
                size={19}
                color={C.white}
              />

              <Text style={styles.primaryText}>
                {refreshing
                  ? 'Cargando...'
                  : 'Reintentar'}
              </Text>

            </Pressable>

            <Pressable
              style={styles.secondaryButton}
              onPress={goToTasks}
            >

              <Text style={styles.secondaryText}>
                Volver a mis tareas
              </Text>

            </Pressable>

          </View>

        ) : !task ? (

          /* PEDIDO NO DISPONIBLE */

          <View style={styles.stateContainer}>

            <View style={styles.emptyIcon}>

              <Lock
                size={35}
                color={C.primary}
              />

            </View>

            <Text style={styles.stateTitle}>
              Pedido no disponible
            </Text>

            <Text style={styles.stateDescription}>
              No encontramos un pedido autorizado
              para consultar su historial.
            </Text>

            <Pressable
              style={styles.primaryButton}
              onPress={goToTasks}
            >

              <ArrowLeft
                size={19}
                color={C.white}
              />

              <Text style={styles.primaryText}>
                Volver a mis tareas
              </Text>

            </Pressable>

          </View>

        ) : (

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.content}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() =>
                  void handleRefresh()
                }
                tintColor={C.primary}
                colors={[C.primary]}
              />
            }
          >

            {/* INTRODUCCIÓN */}

            <View style={styles.heading}>

              <View style={styles.eyebrow}>

                <View style={styles.dot} />

                <Text style={styles.eyebrowText}>
                  TRAZABILIDAD DE PRODUCCIÓN
                </Text>

              </View>

              <Text style={styles.title}>
                Historial de inspecciones
              </Text>

              <Text style={styles.description}>
                Consulta los resultados y las
                evidencias de los controles
                de calidad realizados.
              </Text>

            </View>

            {/* INFORMACIÓN DEL PEDIDO */}

            <View style={styles.hero}>

              <View style={styles.heroTop}>

                <View style={styles.heroIcon}>

                  <Package
                    size={25}
                    color={C.green}
                  />

                </View>

                <View style={styles.heroCodeBadge}>

                  <Text style={styles.heroCode}>
                    {task.code}
                  </Text>

                </View>

              </View>

              <Text style={styles.heroTitle}>
                {task.title}
              </Text>

              <Text style={styles.heroDescription}>
                {task.customer}
              </Text>

              <Text style={styles.heroDescription}>
                {task.quantity} unidades
              </Text>

              <View style={styles.statusBadge}>

                <View style={styles.dot} />

                <Text style={styles.statusText}>
                  {getTaskStatusLabel(task)}
                </Text>

              </View>

            </View>

            {/* RESUMEN */}

            <View style={styles.statsRow}>

              <SummaryCard
                label="Inspecciones"
                value={total}
                icon={ClipboardCheck}
                background={C.blue}
                color={C.primary}
              />

              <SummaryCard
                label="Aprobadas"
                value={approved}
                icon={CheckCircle2}
                background={C.green}
                color={C.success}
              />

              <SummaryCard
                label="Rechazadas"
                value={rejected}
                icon={AlertCircle}
                background={C.dangerLight}
                color={C.danger}
              />

            </View>

            <View style={styles.statsRow}>
              <SummaryCard
                label="Pendientes de autorización"
                value={pending}
                icon={Clock3}
                background={C.blue}
                color={C.primary}
              />
            </View>

            {/* TOTAL DE EVIDENCIAS */}

            <View style={styles.evidenceSummary}>

              <View style={styles.evidenceIcon}>

                <Images
                  size={24}
                  color={C.primary}
                />

              </View>

              <View style={styles.evidenceInfo}>

                <Text style={styles.evidenceTitle}>
                  Evidencias registradas
                </Text>

                <Text style={styles.description}>
                  {evidenceTotal}{' '}
                  {evidenceTotal === 1
                    ? 'fotografía almacenada'
                    : 'fotografías almacenadas'}
                </Text>

              </View>

              <ShieldCheck
                size={23}
                color={C.accent}
              />

            </View>

            {/* FILTROS */}

            <View style={styles.filters}>

              {FILTERS.map((item) => {

                const selected =
                  filter === item.id;

                return (

                  <Pressable
                    key={item.id}
                    onPress={() =>
                      setFilter(item.id)
                    }
                    accessibilityRole="button"
                    accessibilityState={{
                      selected,
                    }}
                    style={[
                      styles.filterButton,

                      selected &&
                        styles.activeFilter,
                    ]}
                  >

                    <Text
                      style={[
                        styles.filterText,

                        selected &&
                          styles.activeFilterText,
                      ]}
                    >

                      {item.label}

                    </Text>

                    <View
                      style={[
                        styles.filterCount,

                        selected &&
                          styles.activeFilterCount,
                      ]}
                    >

                      <Text
                        style={[
                          styles.filterCountText,

                          selected &&
                            styles.activeFilterText,
                        ]}
                      >

                        {counts[item.id]}

                      </Text>

                    </View>

                  </Pressable>

                );
              })}

            </View>

            {/* ENCABEZADO DEL HISTORIAL */}

            <View style={styles.sectionHeader}>

              <Text style={styles.sectionTitle}>
                Registro de inspecciones
              </Text>

              <Text style={styles.resultCount}>

                {filteredInspections.length}{' '}

                {filteredInspections.length === 1
                  ? 'registro'
                  : 'registros'}

              </Text>

            </View>

            {/* HISTORIAL */}

            <View style={styles.inspectionList}>

              {filteredInspections.length > 0 ? (

                filteredInspections.map(
                  (inspection, index) => (

                    <InspectionCard
                      key={inspection.id}
                      inspection={inspection}
                      initiallyExpanded={index === 0}
                    />

                  )
                )

              ) : (

                /* HISTORIAL VACÍO */

                <View style={styles.emptyCard}>

                  <View style={styles.emptyIcon}>

                    <History
                      size={36}
                      color={C.primary}
                      strokeWidth={1.6}
                    />

                  </View>

                  <Text style={styles.emptyTitle}>

                    {total === 0
                      ? 'Sin inspecciones registradas'
                      : 'No hay resultados'}

                  </Text>

                  <Text style={styles.emptyDescription}>

                    {total === 0
                      ? 'Este pedido todavía no tiene controles de calidad registrados.'
                      : 'No existen inspecciones que coincidan con el filtro seleccionado.'}

                  </Text>

                  {filter !== 'all' && (

                    <Pressable
                      style={styles.secondaryButton}
                      onPress={() => setFilter('all')}
                    >

                      <Text style={styles.secondaryText}>
                        Ver todas las inspecciones
                      </Text>

                    </Pressable>

                  )}

                </View>

              )}

            </View>

            {/* SEGURIDAD */}

            <View style={styles.securityCard}>

              <Lock
                size={23}
                color={C.success}
              />

              <View style={styles.securityContent}>

                <Text style={styles.securityTitle}>
                  Registro protegido
                </Text>

                <Text style={styles.securityText}>
                  El historial es de solo lectura.
                  No puedes modificar ni eliminar
                  inspecciones o evidencias desde
                  esta pantalla.
                </Text>

              </View>

            </View>

            {/* VOLVER AL PEDIDO */}

            <Pressable
              onPress={goBack}
              style={({ pressed }) => [
                styles.primaryButton,
                pressed && styles.pressed,
              ]}
            >

              <ArrowLeft
                size={20}
                color={C.white}
              />

              <Text style={styles.primaryText}>
                Volver al pedido
              </Text>

            </Pressable>

            <Pressable
              style={styles.tasksLink}
              onPress={goToTasks}
            >

              <Text style={styles.tasksLinkText}>
                Ver todas mis tareas
              </Text>

              <ArrowRight
                size={17}
                color={C.primary}
              />

            </Pressable>

            {/* PIE DE PÁGINA */}

            <View style={styles.footer}>

              <Text style={styles.footerBrand}>
                textilflow.
              </Text>

              <Text style={styles.footerText}>
                Hecho para que todo fluya.
              </Text>

              <Text style={styles.footerText}>
                Historial de calidad · MVP local
              </Text>

            </View>

          </ScrollView>

        )}

      </View>

    </SafeAreaView>

  );
}

// ==========================================
// COMPONENTE DE ESTADÍSTICAS
// ==========================================

interface SummaryCardProps {
  label: string;
  value: number;
  icon: typeof ClipboardCheck;
  background: string;
  color: string;
}

function SummaryCard({
  label,
  value,
  icon: Icon,
  background,
  color,
}: SummaryCardProps) {

  return (

    <View
      style={[
        styles.statCard,
        { backgroundColor: background },
      ]}
    >

      <Icon
        size={23}
        color={color}
        strokeWidth={1.8}
      />

      <Text
        style={[
          styles.statNumber,
          { color },
        ]}
      >

        {String(value).padStart(2, '0')}

      </Text>

      <Text style={styles.statLabel}>
        {label}
      </Text>

    </View>

  );
}

// ==========================================
// ESTILOS
// ==========================================

const styles = StyleSheet.create({

  safeArea: {
    flex: 1,
    backgroundColor: C.background,
  },

  shell: {
    flex: 1,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.surface,
    paddingHorizontal: 18,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    gap: 12,
  },

  backButton: {
    width: 43,
    height: 43,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center',
  },

  headerContent: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },

  brand: {
    fontFamily: F.extraBold,
    fontSize: 16,
    color: C.primary,
  },

  breadcrumb: {
    fontFamily: F.medium,
    fontSize: 10,
    color: C.secondary,
  },

  avatar: {
    width: 42,
    height: 42,
    borderRadius: 23,
    backgroundColor: '#DCE6D8',
    alignItems: 'center',
    justifyContent: 'center',
  },

  initials: {
    fontFamily: F.bold,
    fontSize: 13,
    color: C.primary,
  },

  content: {
    paddingHorizontal: 18,
    paddingTop: 25,
    paddingBottom: 35,
    gap: 20,
  },

  heading: {
    gap: 11,
  },

  eyebrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },

  dot: {
    width: 8,
    height: 8,
    borderRadius: 5,
    backgroundColor: C.accent,
  },

  eyebrowText: {
    fontFamily: F.bold,
    fontSize: 9,
    letterSpacing: 1.2,
    color: C.secondary,
  },

  title: {
    fontFamily: F.extraBold,
    fontSize: 29,
    lineHeight: 37,
    color: C.primary,
    letterSpacing: -0.7,
  },

  description: {
    fontFamily: F.medium,
    fontSize: 13,
    lineHeight: 21,
    color: C.secondary,
  },

  hero: {
    backgroundColor: C.primary,
    borderRadius: 24,
    padding: 21,
    gap: 12,
  },

  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  heroIcon: {
    width: 49,
    height: 49,
    borderRadius: 14,
    backgroundColor: '#315563',
    alignItems: 'center',
    justifyContent: 'center',
  },

  heroCodeBadge: {
    backgroundColor: '#315563',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 20,
  },

  heroCode: {
    fontFamily: F.bold,
    fontSize: 11,
    color: C.green,
  },

  heroTitle: {
    fontFamily: F.extraBold,
    fontSize: 25,
    lineHeight: 33,
    color: C.white,
  },

  heroDescription: {
    fontFamily: F.medium,
    fontSize: 13,
    color: '#DDE7E3',
  },

  statusBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: C.green,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 5,
  },

  statusText: {
    fontFamily: F.bold,
    fontSize: 11,
    color: C.primary,
  },

  statsRow: {
    flexDirection: 'row',
    gap: 8,
  },

  statCard: {
    flex: 1,
    minWidth: 0,
    borderRadius: 17,
    padding: 12,
    gap: 9,
  },

  statNumber: {
    fontFamily: F.extraBold,
    fontSize: 27,
  },

  statLabel: {
    fontFamily: F.semibold,
    fontSize: 10,
    color: C.primary,
  },

  evidenceSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 17,
    padding: 15,
    gap: 12,
  },

  evidenceIcon: {
    width: 47,
    height: 47,
    backgroundColor: C.blue,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },

  evidenceInfo: {
    flex: 1,
    gap: 5,
  },

  evidenceTitle: {
    fontFamily: F.bold,
    fontSize: 13,
    color: C.primary,
  },

  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },

  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E8EEE3',
    borderRadius: 25,
    paddingHorizontal: 11,
    paddingVertical: 10,
    gap: 6,
  },

  activeFilter: {
    backgroundColor: C.primary,
  },

  filterText: {
    fontFamily: F.semibold,
    fontSize: 11,
    color: C.primary,
  },

  activeFilterText: {
    color: C.white,
  },

  filterCount: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 4,
    borderRadius: 12,
    backgroundColor: '#D8E3D4',
    alignItems: 'center',
    justifyContent: 'center',
  },

  activeFilterCount: {
    backgroundColor: '#456775',
  },

  filterCountText: {
    fontFamily: F.bold,
    fontSize: 10,
    color: C.primary,
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },

  sectionTitle: {
    flexShrink: 1,
    fontFamily: F.extraBold,
    fontSize: 18,
    color: C.primary,
  },

  resultCount: {
    fontFamily: F.medium,
    fontSize: 11,
    color: C.secondary,
  },

  inspectionList: {
    gap: 15,
  },

  emptyCard: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 21,
    padding: 25,
    alignItems: 'center',
    gap: 14,
  },

  emptyIcon: {
    width: 75,
    height: 75,
    borderRadius: 23,
    backgroundColor: '#E8EEE3',
    alignItems: 'center',
    justifyContent: 'center',
  },

  errorIcon: {
    width: 75,
    height: 75,
    borderRadius: 23,
    backgroundColor: C.dangerLight,
    alignItems: 'center',
    justifyContent: 'center',
  },

  emptyTitle: {
    fontFamily: F.extraBold,
    fontSize: 17,
    color: C.primary,
    textAlign: 'center',
  },

  emptyDescription: {
    fontFamily: F.medium,
    fontSize: 13,
    lineHeight: 21,
    color: C.secondary,
    textAlign: 'center',
  },

  stateContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 25,
    gap: 17,
  },

  stateTitle: {
    fontFamily: F.extraBold,
    fontSize: 19,
    color: C.primary,
    textAlign: 'center',
  },

  stateDescription: {
    fontFamily: F.medium,
    fontSize: 13,
    lineHeight: 22,
    color: C.secondary,
    textAlign: 'center',
  },

  securityCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#E8EEE3',
    borderRadius: 15,
    padding: 16,
    gap: 12,
  },

  securityContent: {
    flex: 1,
    gap: 6,
  },

  securityTitle: {
    fontFamily: F.bold,
    fontSize: 13,
    color: C.primary,
  },

  securityText: {
    fontFamily: F.medium,
    fontSize: 12,
    lineHeight: 20,
    color: C.secondary,
  },

  primaryButton: {
    backgroundColor: C.primary,
    borderRadius: 13,
    minHeight: 53,
    paddingHorizontal: 20,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },

  primaryText: {
    fontFamily: F.bold,
    fontSize: 13,
    color: C.white,
  },

  secondaryButton: {
    backgroundColor: C.green,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },

  secondaryText: {
    fontFamily: F.bold,
    fontSize: 12,
    color: C.primary,
  },

  tasksLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 10,
  },

  tasksLinkText: {
    fontFamily: F.bold,
    fontSize: 12,
    color: C.primary,
  },

  footer: {
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingTop: 20,
    paddingBottom: 10,
    gap: 7,
  },

  footerBrand: {
    fontFamily: F.extraBold,
    fontSize: 17,
    color: C.primary,
  },

  footerText: {
    fontFamily: F.medium,
    fontSize: 11,
    color: C.secondary,
  },

  pressed: {
    opacity: 0.75,
  },

});
