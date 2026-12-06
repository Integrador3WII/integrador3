import { matchesTaskFilter } from '../../src/services/task-filter.service';
import { isDemoMode } from '../../src/config/api.config';
import { ROUTES as TEXTILFLOW_ROUTES } from '../../src/navigation/routes';

import { getInitials } from '../../src/utils/getInitials';

import { useState, useMemo, useEffect } from 'react';

import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  RefreshControl,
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
  Search,
  ClipboardList,
  Package,
  X,
  User,
  LogOut,
  RefreshCw,
} from 'lucide-react-native';

import {
  useAuth,
} from '../../src/context/AuthContext';

import {
  useTasks,
} from '../../src/context/TaskContext';

import OperatorHeader from
  '../../src/components/operator/OperatorHeader';

import OperatorNav, {
  type OperatorTab,
} from '../../src/components/operator/OperatorNav';

import TaskCard from
  '../../src/components/operator/TaskCard';

import {
  OPERATOR_COLORS as C,
  OPERATOR_FONTS as F,
} from '../../src/constants/operatorTheme';

import type {
  Task,
  TaskStatus,
} from '../../src/types/task';

type TaskFilter = 'all' | TaskStatus;

type Panel =
  | 'profile'
  | null;

const FILTERS: {
  id: TaskFilter;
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
    id: 'production',
    label: 'En producción',
  },
  {
    id: 'review',
    label: 'En revisión',
  },
  {
    id: 'completed',
    label: 'Finalizado',
  },
];

function normalizeFilter(
  value: unknown
): TaskFilter {
  const validFilters: TaskFilter[] = [
    'all',
    'pending',
    'production',
    'review',
    'completed',
  ];

  if (
    typeof value === 'string' &&
    validFilters.includes(value as TaskFilter)
  ) {
    return value as TaskFilter;
  }

  return 'all';
}

export default function TasksScreen() {
  const router = useRouter();

  const params = useLocalSearchParams<{
    filter?: string;
  }>();

  const {
    operator,
    logout,
  } = useAuth();

  const {
    tasks,
    isLoading,
    error,
    reload,
  } = useTasks();

  const [filter, setFilter] =
    useState<TaskFilter>(
      normalizeFilter(params.filter)
    );

  const [search, setSearch] =
    useState('');

  const [panel, setPanel] =
    useState<Panel>(null);

  const [logoutError, setLogoutError] =
    useState('');

  const [isLoggingOut, setIsLoggingOut] =
    useState(false);

  useEffect(() => {
    setFilter(
      normalizeFilter(params.filter)
    );
  }, [params.filter]);

  // Solamente pedidos asignados al operador.

  const assignedTasks = useMemo(() => {
    return tasks.filter(
      (task) =>
        task.operatorId === operator?.id
    );
  }, [tasks, operator?.id]);

  // Contadores actualizados automáticamente.

  const counts = useMemo<
    Record<TaskFilter, number>
  >(() => {
    return {
      all: assignedTasks.length,

      pending: assignedTasks.filter(
        (task) => matchesTaskFilter(task, 'pending')
      ).length,

      production: assignedTasks.filter(
        (task) => matchesTaskFilter(task, 'production')
      ).length,

      review: assignedTasks.filter(
        (task) => matchesTaskFilter(task, 'review')
      ).length,

      completed: assignedTasks.filter(
        (task) => matchesTaskFilter(task, 'completed')
      ).length,
    };
  }, [assignedTasks]);

  // Buscador y filtros combinados.

  const filteredTasks = useMemo(() => {
    const query = search
      .trim()
      .toLowerCase();

    return assignedTasks.filter((task) => {
      const matchesFilter =
        filter === 'all' ||
        matchesTaskFilter(task, filter);

      const matchesSearch =
        query === '' ||
        task.code.toLowerCase().includes(query) ||
        task.title.toLowerCase().includes(query) ||
        task.customer.toLowerCase().includes(query);

      return matchesFilter && matchesSearch;
    });
  }, [assignedTasks, filter, search]);

  // Navegación principal.

  function handleNavigation(
    tab: OperatorTab
  ) {
    setPanel(null);

    if (tab === 'home') {
      router.replace(TEXTILFLOW_ROUTES.home);
      return;
    }

    if (tab === 'qr') {
      router.replace(TEXTILFLOW_ROUTES.qr);
      return;
    }

    setFilter('all');
    setSearch('');
  }

  // Abrir detalle individual.

  function openTask(task: Task) {
    router.push({
      pathname: TEXTILFLOW_ROUTES.orderDetail,
      params: {
        id: task.id,
      },
    });
  }

  function clearFilters() {
    setFilter('all');
    setSearch('');
  }

  // Cerrar sesión.

  async function handleLogout() {
    if (isLoggingOut) {
      return;
    }

    setIsLoggingOut(true);
    setLogoutError('');

    try {
      await logout();

      setPanel(null);

      router.replace(TEXTILFLOW_ROUTES.login);

    } catch {
      setLogoutError(
        'No se pudo cerrar la sesión. Intenta nuevamente.'
      );
    } finally {
      setIsLoggingOut(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>

      <View style={styles.shell}>

        {/* ENCABEZADO */}

        <OperatorHeader
          page="Mis tareas"
          onNotifications={() => {
            setPanel(null);
            router.push(TEXTILFLOW_ROUTES.notifications);
          }}
          
        />

        {/* NAVEGACIÓN */}

        <OperatorNav
          active="tasks"
          onChange={handleNavigation}
        />

        {/* ESTADO DE CARGA */}

        {isLoading ? (
          <View style={styles.stateContainer}>

            <ActivityIndicator
              size="large"
              color={C.primary}
            />

            <Text style={styles.stateTitle}>
              Cargando pedidos
            </Text>

            <Text style={styles.stateDescription}>
              Estamos preparando tus tareas
              asignadas.
            </Text>

          </View>

        ) : error ? (

          /* ESTADO DE ERROR */

          <View style={styles.stateContainer}>

            <View style={styles.emptyIcon}>
              <Package
                size={36}
                color={C.primary}
              />
            </View>

            <Text style={styles.stateTitle}>
              No se pudieron cargar los pedidos
            </Text>

            <Text style={styles.stateDescription}>
              {error}
            </Text>

            <Pressable
              style={styles.primaryButton}
              onPress={() => void reload()}
            >
              <RefreshCw
                size={18}
                color="#FFFFFF"
              />

              <Text style={styles.primaryText}>
                Reintentar
              </Text>
            </Pressable>

          </View>

        ) : (

          <ScrollView
            refreshControl={<RefreshControl refreshing={isLoading} onRefresh={() => void reload()} />}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.content}
          >

            {/* INTRODUCCIÓN */}

            <Text style={styles.description}>
              {isDemoMode ? 'Modo demostración. Los pedidos de esta lista son de ejemplo.\n' : ''}
              Consulta tus pedidos asignados,
              organiza tu jornada y mantén la
              producción en movimiento.
            </Text>

            {/* RESUMEN DE TAREAS */}

            <View style={styles.summaryCard}>

              <View style={styles.summaryIcon}>
                <ClipboardList
                  size={27}
                  color={C.primary}
                  strokeWidth={1.7}
                />
              </View>

              <View style={styles.summaryInfo}>

                <Text style={styles.summaryNumber}>
                  {String(
                    assignedTasks.length
                  ).padStart(2, '0')}
                </Text>

                <Text style={styles.summaryLabel}>
                  Tareas asignadas
                </Text>

              </View>

              <View style={styles.summaryBadge}>

                <View style={styles.dot} />

                <Text style={styles.summaryBadgeText}>
                  Mi producción
                </Text>

              </View>

            </View>

            {/* BUSCADOR */}

            <View style={styles.searchContainer}>

              <Search
                size={21}
                color={C.secondary}
                strokeWidth={1.7}
              />

              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Buscar pedido..."
                placeholderTextColor="#89958F"
                style={styles.searchInput}
                autoCorrect={false}
                accessibilityLabel="Buscar pedido"
              />

              {search.length > 0 && (
                <Pressable
                  onPress={() => setSearch('')}
                  accessibilityLabel="Limpiar búsqueda"
                  hitSlop={10}
                >
                  <X
                    size={18}
                    color={C.secondary}
                  />
                </Pressable>
              )}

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

            {/* ENCABEZADO DE PEDIDOS */}

            <View style={styles.sectionHeader}>

              <Text style={styles.sectionTitle}>
                Pedidos asignados
              </Text>

              <Text style={styles.resultCount}>
                {filteredTasks.length}{' '}
                {filteredTasks.length === 1
                  ? 'tarea'
                  : 'tareas'}
              </Text>

            </View>

            {/* LISTADO */}

            <View style={styles.taskList}>

              {filteredTasks.length > 0 ? (

                filteredTasks.map((task) => (

                  <TaskCard
                    key={task.id}
                    task={task}
                    onPress={() =>
                      openTask(task)
                    }
                  />

                ))

              ) : (

                /* ESTADO VACÍO */

                <View style={styles.emptyCard}>

                  <View style={styles.emptyIcon}>
                    <Package
                      size={35}
                      color={C.primary}
                      strokeWidth={1.6}
                    />
                  </View>

                  <Text style={styles.emptyTitle}>
                    No encontramos pedidos
                  </Text>

                  <Text style={styles.emptyDescription}>
                    {search.trim()
                      ? 'No existen pedidos que coincidan con tu búsqueda.'
                      : 'No tienes tareas asignadas en este estado.'}
                  </Text>

                  {(filter !== 'all' ||
                    search !== '') && (

                    <Pressable
                      style={styles.secondaryButton}
                      onPress={clearFilters}
                    >
                      <Text style={styles.secondaryText}>
                        Ver todas las tareas
                      </Text>
                    </Pressable>

                  )}

                </View>

              )}

            </View>

            {/* PIE DE PÁGINA */}

            <View style={styles.footer}>

              <View style={styles.footerLine} />

              <Text style={styles.footerBrand}>
                textilflow.
              </Text>

              <Text style={styles.footerText}>
                Hecho para que todo fluya.
              </Text>

            </View>

          </ScrollView>

        )}

        {/* MODALES */}

        <Modal
          visible={panel === 'profile'}
          transparent
          animationType="fade"
          onRequestClose={() => setPanel(null)}
        >

          <View style={styles.overlay}>

            <View style={styles.modalCard}>

              <View style={styles.modalHeader}>

                <Text style={styles.modalTitle}>
                  Mi perfil
                </Text>

                <Pressable
                  onPress={() => setPanel(null)}
                  accessibilityLabel="Cerrar ventana"
                >
                  <X
                    size={24}
                    color={C.primary}
                  />
                </Pressable>

              </View>

              {/* PERFIL */}

              {panel === 'profile' && (

                <View style={styles.panelContent}>

                  <View style={styles.profileAvatar}>

                    <Text style={styles.profileInitials}>
                      {getInitials(operator?.fullName ?? '')}
                    </Text>

                  </View>

                  <Text style={styles.profileName}>
                    {operator?.fullName || 'Operador'}
                  </Text>

                  <View style={styles.profileRole}>

                    <User
                      size={16}
                      color={C.primary}
                    />

                    <Text style={styles.profileRoleText}>
                      Operador de producción
                    </Text>

                  </View>

                  <View style={styles.profileStatus}>

                    <View style={styles.dot} />

                    <Text style={styles.profileStatusText}>
                      Cuenta activa
                    </Text>

                  </View>

                  {logoutError !== '' && (
                    <Text style={styles.errorText}>
                      {logoutError}
                    </Text>
                  )}

                  <Pressable
                    style={[
                      styles.logoutButton,

                      isLoggingOut && {
                        opacity: 0.6,
                      },
                    ]}
                    disabled={isLoggingOut}
                    onPress={() =>
                      void handleLogout()
                    }
                  >

                    {isLoggingOut ? (

                      <ActivityIndicator
                        color="#A64E45"
                      />

                    ) : (

                      <>
                        <LogOut
                          size={19}
                          color="#A64E45"
                        />

                        <Text style={styles.logoutText}>
                          Cerrar sesión
                        </Text>
                      </>

                    )}

                  </Pressable>

                </View>

              )}

            </View>

          </View>

        </Modal>

      </View>

    </SafeAreaView>
  );
}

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
    backgroundColor: '#F3F5EF',
  },

  content: {
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 30,
    gap: 20,
  },

  description: {
    fontFamily: F.medium,
    fontSize: 13,
    lineHeight: 21,
    color: C.secondary,
  },

  summaryCard: {
    backgroundColor: '#D8E8CE',
    borderRadius: 19,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    minHeight: 92,
  },

  summaryIcon: {
    width: 57,
    height: 57,
    backgroundColor: '#EDF4E7',
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },

  summaryInfo: {
    flex: 1,
    gap: 3,
  },

  summaryNumber: {
    fontFamily: F.extraBold,
    fontSize: 30,
    color: C.primary,
  },

  summaryLabel: {
    fontFamily: F.medium,
    fontSize: 12,
    color: C.secondary,
  },

  summaryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },

  summaryBadgeText: {
    fontFamily: F.semibold,
    fontSize: 10,
    color: C.primary,
  },

  dot: {
    width: 7,
    height: 7,
    borderRadius: 5,
    backgroundColor: '#80A58F',
  },

  searchContainer: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 13,
    minHeight: 52,
    paddingHorizontal: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  searchInput: {
    flex: 1,
    minWidth: 0,
    minHeight: 48,
    fontFamily: F.medium,
    fontSize: 13,
    color: C.primary,
  },

  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },

  filterButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#E8EEE3',
    borderRadius: 30,
    paddingHorizontal: 11,
    paddingVertical: 10,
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
    color: '#FFFFFF',
  },

  filterCount: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 4,
    backgroundColor: '#D8E3D4',
    borderRadius: 12,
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
    fontFamily: F.extraBold,
    fontSize: 19,
    color: C.primary,
    flexShrink: 1,
  },

  resultCount: {
    fontFamily: F.medium,
    fontSize: 11,
    color: C.secondary,
  },

  taskList: {
    gap: 15,
  },

  emptyCard: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 20,
    padding: 25,
    alignItems: 'center',
    gap: 14,
  },

  emptyIcon: {
    width: 75,
    height: 75,
    borderRadius: 22,
    backgroundColor: '#E8EEE3',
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

  secondaryButton: {
    backgroundColor: '#D8E8CE',
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },

  secondaryText: {
    fontFamily: F.bold,
    fontSize: 12,
    color: C.primary,
  },

  stateContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 25,
    gap: 18,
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
    lineHeight: 21,
    color: C.secondary,
    textAlign: 'center',
  },

  primaryButton: {
    backgroundColor: C.primary,
    borderRadius: 13,
    paddingHorizontal: 24,
    paddingVertical: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },

  primaryText: {
    fontFamily: F.bold,
    fontSize: 13,
    color: '#FFFFFF',
  },

  footer: {
    paddingTop: 10,
    paddingBottom: 15,
    gap: 8,
  },

  footerLine: {
    height: 1,
    backgroundColor: C.border,
    marginBottom: 10,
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

  overlay: {
    flex: 1,
    backgroundColor: 'rgba(17,39,46,0.48)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },

  modalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: C.surface,
    borderRadius: 23,
    padding: 24,
    gap: 20,
  },

  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  modalTitle: {
    fontFamily: F.extraBold,
    fontSize: 21,
    color: C.primary,
  },

  panelContent: {
    gap: 16,
  },

  profileAvatar: {
    width: 82,
    height: 82,
    borderRadius: 42,
    backgroundColor: '#D8E8CE',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },

  profileInitials: {
    fontFamily: F.extraBold,
    fontSize: 28,
    color: C.primary,
  },

  profileName: {
    fontFamily: F.extraBold,
    fontSize: 21,
    color: C.primary,
    textAlign: 'center',
  },

  profileRole: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },

  profileRoleText: {
    fontFamily: F.medium,
    fontSize: 13,
    color: C.secondary,
  },

  profileStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },

  profileStatusText: {
    fontFamily: F.semibold,
    fontSize: 12,
    color: '#52775C',
  },

  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F4E3DF',
    borderRadius: 13,
    padding: 16,
    marginTop: 10,
    gap: 10,
  },

  logoutText: {
    fontFamily: F.bold,
    fontSize: 13,
    color: '#A64E45',
  },

  errorText: {
    fontFamily: F.medium,
    fontSize: 12,
    color: '#A64E45',
    textAlign: 'center',
  },

});
