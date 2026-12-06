import { AppState } from 'react-native';
import { adaptTaskForInterface } from '../adapters/remote-task.adapter';

import { loadOperatorTasks } from '../services/operator-data.service';

import type {
  OperatorRemoteTask,
} from '../adapters/remote-task.adapter';

import { isApiMode } from '../config/api.config';

import {
  canSubmitQualityInspection,
  validateMobileQualityResult,
} from '../services/quality-authorization.service';


import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import AsyncStorage from
  '@react-native-async-storage/async-storage';

import { useAuth } from './AuthContext';

import { MOCK_TASKS } from '../mocks/tasks';

import {
  transitionTask,
} from '../services/task.service';

import {
  inspectTask,
  getTaskInspections,
} from '../services/quality.service';

import {
  validateEvidenceList,
  verifyEvidenceFiles,
} from '../services/evidence.service';

import type {
  Task,
  TaskStatus,
} from '../types/task';

import type {
  TaskHistory,
} from '../types/taskHistory';

import type {
  QualityInspection,
  QualityResult,
  QualityEvidence,
} from '../types/quality';

// ==========================================
// ESTRUCTURA DEL ALMACENAMIENTO LOCAL
// ==========================================

interface TaskSnapshot {
  tasks: Task[];
  history: TaskHistory[];
  inspections: QualityInspection[];
}

// ==========================================
// FUNCIONES DISPONIBLES EN EL CONTEXTO
// ==========================================

interface TaskContextType {
  remoteTasks?: OperatorRemoteTask[];
  isRemote?: boolean;
  tasks: Task[];

  history: TaskHistory[];

  inspections: QualityInspection[];

  isLoading: boolean;

  isSaving: boolean;

  error: string;

  getTask: (
    id: string
  ) => Task | undefined;

  getHistory: (
    id: string
  ) => TaskHistory[];

  getInspections: (
    id: string
  ) => QualityInspection[];

  updateStatus: (
    taskId: string,
    newStatus: TaskStatus,
    observation?: string
  ) => Promise<void>;

  submitInspection: (
    taskId: string,
    result: QualityResult,
    observation?: string,
    evidence?: QualityEvidence[]
  ) => Promise<QualityInspection>;

  reload: () => Promise<void>;
}

// ==========================================
// CREAR CONTEXTO
// ==========================================

const TaskContext =
  createContext<TaskContextType | undefined>(
    undefined
  );

// ==========================================
// CONFIGURACIÓN DEL ALMACENAMIENTO
// ==========================================

// Conservamos la clave original para
// mantener los pedidos existentes.

const STORAGE_PREFIX =
  '@textilflow/tasks/v1/';

// ==========================================
// ESTADO VACÍO
// ==========================================

function createEmptySnapshot(): TaskSnapshot {
  return {
    tasks: [],
    history: [],
    inspections: [],
  };
}

// ==========================================
// PROVEEDOR PRINCIPAL
// ==========================================

export function TaskProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { operator } = useAuth();

  if (isApiMode) {
    return (
      <RemoteTaskProvider
        key={operator?.id ?? 'anonymous'}
      >
        {children}
      </RemoteTaskProvider>
    );
  }

  return (
    <OperatorTaskProvider
      key={operator?.id ?? 'anonymous'}
    >
      {children}
    </OperatorTaskProvider>
  );
}

// ==========================================
// PROVEEDOR POR OPERADOR
// ==========================================


function RemoteTaskProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { operator } = useAuth();

  const operatorId = operator?.id;

  const [remoteTasks, setRemoteTasks] =
    useState<OperatorRemoteTask[]>([]);

  const [isLoading, setIsLoading] =
    useState(true);

  const [error, setError] =
    useState('');

  const requestRef = useRef(0);
  const refreshInFlight = useRef(false);

  async function reload(background = false) {
    if (background && refreshInFlight.current) return;
    const requestId = ++requestRef.current;
    refreshInFlight.current = true;

    if (!background) {
      setIsLoading(true);
      setError('');
    }

    try {
      const result = operatorId
        ? await loadOperatorTasks(operatorId)
        : [];

      if (requestId === requestRef.current) {
        setRemoteTasks(result);
        setError('');
      }
    } catch (err) {
      if (requestId === requestRef.current) {
        setRemoteTasks([]);

        setError(
          err instanceof Error
            ? err.message
            : 'No se pudieron cargar las tareas.'
        );
      }
    } finally {
      if (requestId === requestRef.current) {
        refreshInFlight.current = false;
        setIsLoading(false);
      }
    }
  }

  useEffect(() => {
    void reload();
    if (!operatorId) return;
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void reload(true);
    });
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void reload(true);
    }, 20000);

    return () => {
      subscription.remove();
      clearInterval(timer);
      requestRef.current += 1;
      refreshInFlight.current = false;
    };
  }, [operatorId]);

  async function rejectWrite(): Promise<never> {
    throw new Error(
      'Modo de lectura. No se guardaron cambios.'
    );
  }

  return (
    <TaskContext.Provider
      value={{
        remoteTasks,
        isRemote: true,

        tasks: remoteTasks.filter(item => item.operatorId === operatorId).map(adaptTaskForInterface),
        history: [],
        inspections: [],

        isLoading,
        isSaving: false,
        error,

        getTask: (id: string) => {
          const task = remoteTasks.find(
            item => item.id === id &&
              item.operatorId === operatorId
          );

          return task
            ? adaptTaskForInterface(task)
            : undefined;
        },
        getHistory: () => [],
        getInspections: () => [],

        updateStatus: rejectWrite,
        submitInspection: rejectWrite,
        reload,
      }}
    >
      {children}
    </TaskContext.Provider>
  );
}

function OperatorTaskProvider({
  children,
}: {
  children: ReactNode;
}) {

  const { operator } = useAuth();

  const operatorId = operator?.id;

  const storageKey =
    STORAGE_PREFIX + operatorId;

  // ========================================
  // ESTADOS PRINCIPALES
  // ========================================

  const [snapshot, setSnapshot] =
    useState<TaskSnapshot>(
      createEmptySnapshot
    );

  const [isLoading, setIsLoading] =
    useState(true);

  const [isSaving, setIsSaving] =
    useState(false);

  const [error, setError] =
    useState('');

  // ========================================
  // REFERENCIAS DE CONTROL
  // ========================================

  const savingRef = useRef(false);

  const loadingRef = useRef(false);

  const readyRef = useRef(false);

  const snapshotRef = useRef(snapshot);

  const mountedRef = useRef(true);

  // ========================================
  // ACTUALIZAR ESTADO COMPARTIDO
  // ========================================

  function applySnapshot(
    value: TaskSnapshot
  ) {
    snapshotRef.current = value;

    if (mountedRef.current) {
      setSnapshot(value);
    }
  }

  // ========================================
  // CARGAR DATOS LOCALES
  // ========================================

  async function reload() {

    if (
      savingRef.current ||
      loadingRef.current
    ) {
      return;
    }

    loadingRef.current = true;

    readyRef.current = false;

    setIsLoading(true);

    setError('');

    try {

      // NO EXISTE UNA SESIÓN ACTIVA

      if (!operatorId) {
        applySnapshot(
          createEmptySnapshot()
        );

        return;
      }

      // RECUPERAR DATOS GUARDADOS

      const saved =
        await AsyncStorage.getItem(
          storageKey
        );

      if (saved) {

        const parsed = JSON.parse(saved);

        // VALIDAR ESTRUCTURA PRINCIPAL

        if (
          !parsed ||
          !Array.isArray(parsed.tasks) ||
          !Array.isArray(parsed.history)
        ) {
          throw new Error(
            'Datos locales inválidos.'
          );
        }

        // VALIDAR INSPECCIONES

        if (
          parsed.inspections !== undefined &&
          !Array.isArray(parsed.inspections)
        ) {
          throw new Error(
            'Registro de inspecciones inválido.'
          );
        }

        const storedTasks: Task[] =
          parsed.tasks;

        const storedHistory: TaskHistory[] =
          parsed.history;

        const storedInspections:
          QualityInspection[] =
            parsed.inspections ?? [];

        // FILTRAR PEDIDOS AUTORIZADOS

        const assignedTasks =
          storedTasks.filter(
            (task) =>
              task.operatorId === operatorId
          );

        const assignedIds = new Set(
          assignedTasks.map(
            (task) => task.id
          )
        );

        // FILTRAR HISTORIAL AUTORIZADO

        const assignedHistory =
          storedHistory.filter(
            (item) =>
              item.operatorId === operatorId &&
              assignedIds.has(item.taskId)
          );

        // FILTRAR INSPECCIONES AUTORIZADAS

        const authorizedInspections =
          storedInspections.filter(
            (item) =>
              item.operatorId === operatorId &&
              assignedIds.has(item.taskId)
          );

        // COMPATIBILIDAD CON INSPECCIONES
        // DE LAS FASES ANTERIORES

        let needsMigration =
          parsed.inspections === undefined;

        const assignedInspections =
          authorizedInspections.map(
            (item) => {

              if (
                item.evidence === undefined
              ) {
                needsMigration = true;

                return {
                  ...item,
                  evidence: [],
                };
              }

              if (
                !Array.isArray(item.evidence)
              ) {
                throw new Error(
                  'Registro de evidencias inválido.'
                );
              }

              return {
                ...item,
                evidence: item.evidence.map(
                  (photo) => ({
                    ...photo,
                  })
                ),
              };
            }
          );

        // RESTAURAR ESTADO COMPLETO

        const restoredSnapshot:
          TaskSnapshot = {

            tasks: assignedTasks,

            history: assignedHistory,

            inspections:
              assignedInspections,
          };

        // GUARDAR MIGRACIÓN SI ES NECESARIO

        if (needsMigration) {

          await AsyncStorage.setItem(
            storageKey,
            JSON.stringify(
              restoredSnapshot
            )
          );
        }

        applySnapshot(
          restoredSnapshot
        );

        readyRef.current = true;

        return;
      }

      // ====================================
      // PRIMER INICIO DE LA APLICACIÓN
      // ====================================


      const initialTasks = operatorId.startsWith(
        'operator-local-'
        )
        ? MOCK_TASKS.map((task) => ({
            ...task,
            operatorId,
          }))
        : MOCK_TASKS
            .filter(
              (task) =>
                task.operatorId === operatorId
            )
            .map(
              (task) => ({ ...task })
            );


      const initialSnapshot:
        TaskSnapshot = {

          tasks: initialTasks,

          history: [],

          inspections: [],
        };

      await AsyncStorage.setItem(
        storageKey,
        JSON.stringify(
          initialSnapshot
        )
      );

      applySnapshot(
        initialSnapshot
      );

      readyRef.current = true;

    } catch (err) {

      readyRef.current = false;

      console.error(
        'Error cargando tareas:',
        err
      );

      if (mountedRef.current) {

        setError(
          'No se pudieron cargar los pedidos locales. Intenta nuevamente.'
        );
      }

    } finally {

      loadingRef.current = false;

      if (mountedRef.current) {
        setIsLoading(false);
      }
    }
  }

  // ========================================
  // CARGAR AL INICIAR SESIÓN
  // ========================================

  useEffect(() => {

    mountedRef.current = true;

    void reload();

    return () => {
      mountedRef.current = false;
    };

  }, [operatorId]);

  // ========================================
  // OBTENER PEDIDO AUTORIZADO
  // ========================================

  function getTask(
    id: string
  ): Task | undefined {

    return snapshot.tasks.find(
      (task) =>
        task.id === id &&
        task.operatorId === operatorId
    );
  }

  // ========================================
  // OBTENER HISTORIAL DEL PEDIDO
  // ========================================

  function getHistory(
    id: string
  ): TaskHistory[] {

    if (!getTask(id)) {
      return [];
    }

    return snapshot.history
      .filter(
        (item) =>
          item.taskId === id &&
          item.operatorId === operatorId
      )
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() -
          new Date(a.createdAt).getTime()
      );
  }

  // ========================================
  // OBTENER INSPECCIONES DEL PEDIDO
  // ========================================

  function getInspections(
    id: string
  ): QualityInspection[] {

    if (
      !operatorId ||
      !getTask(id)
    ) {
      return [];
    }

    return getTaskInspections(
      snapshot.inspections,
      id,
      operatorId
    );
  }

  // ========================================
  // VALIDAR DISPONIBILIDAD
  // ========================================

  function validateOperation() {

    if (
      !operator ||
      operator.role !== 'operator' ||
      !operator.isActive
    ) {
      throw new Error(
        'Debes iniciar sesión con una cuenta de operador activa.'
      );
    }

    if (
      !readyRef.current ||
      loadingRef.current
    ) {
      throw new Error(
        'Los pedidos todavía no están disponibles.'
      );
    }

    if (savingRef.current) {
      throw new Error(
        'Ya existe una operación en curso.'
      );
    }

    return operator;
  }

  // ========================================
  // BLOQUEAR OPERACIONES SIMULTÁNEAS
  // ========================================

  function startSaving() {

    savingRef.current = true;

    if (mountedRef.current) {
      setIsSaving(true);
    }
  }

  function finishSaving() {

    savingRef.current = false;

    if (mountedRef.current) {
      setIsSaving(false);
    }
  }

  // ========================================
  // GUARDADO CONJUNTO
  // ========================================

  async function persistSnapshot(
    value: TaskSnapshot
  ) {

    try {

      await AsyncStorage.setItem(
        storageKey,
        JSON.stringify(value)
      );

    } catch (err) {

      console.error(
        'Error guardando datos:',
        err
      );

      throw new Error(
        'No se pudo guardar la operación. Intenta nuevamente.'
      );
    }

    // Actualizar la interfaz únicamente
    // después de guardar correctamente.

    applySnapshot(value);
  }

  // ========================================
  // CAMBIAR ESTADO NORMAL DE PRODUCCIÓN
  // ========================================

  async function updateStatus(
    taskId: string,
    newStatus: TaskStatus,
    observation = ''
  ): Promise<void> {

    const activeOperator =
      validateOperation();

    startSaving();

    try {

      const current =
        snapshotRef.current;

      const result = transitionTask(
        current.tasks,
        {
          taskId,

          operatorId:
            activeOperator.id,

          operatorName:
            activeOperator.fullName,

          newStatus,

          observation,
        }
      );

      const updatedSnapshot:
        TaskSnapshot = {

          tasks: result.tasks,

          history: [
            result.history,
            ...current.history,
          ],

          // CONSERVAR INSPECCIONES

          inspections:
            current.inspections,
        };

      await persistSnapshot(
        updatedSnapshot
      );

    } finally {

      finishSaving();
    }
  }

  // ========================================
  // VALIDAR QUE LAS EVIDENCIAS NO HAYAN
  // SIDO UTILIZADAS EN OTRA INSPECCIÓN
  // ========================================

  function validateUnusedEvidence(
    evidence: QualityEvidence[],
    inspections: QualityInspection[]
  ): void {

    const usedIds =
      new Set<string>();

    const usedUris =
      new Set<string>();

    for (const inspection of inspections) {

      for (
        const item of inspection.evidence ?? []
      ) {
        usedIds.add(item.id);

        usedUris.add(item.uri);
      }
    }

    for (const item of evidence) {

      if (
        usedIds.has(item.id) ||
        usedUris.has(item.uri)
      ) {
        throw new Error(
          'Una fotografía ya pertenece a otra inspección.'
        );
      }
    }
  }

  // ========================================
  // REGISTRAR CONTROL DE CALIDAD
  // CON EVIDENCIAS FOTOGRÁFICAS
  // ========================================

  async function submitInspection(
    taskId: string,
    result: QualityResult,
    observation = '',
    evidence: QualityEvidence[] = []
  ): Promise<QualityInspection> {

    // 1. VALIDAR OPERADOR ACTIVO

    const activeOperator =
      validateOperation();

    // 2. BLOQUEAR OPERACIONES SIMULTÁNEAS

    startSaving();

    try {

      // 3. OBTENER ESTADO ACTUAL

      const current =
        snapshotRef.current;

      // 4. VALIDAR PEDIDO AUTORIZADO

      const task = current.tasks.find(
        (item) =>
          item.id === taskId &&
          item.operatorId ===
            activeOperator.id
      );

      if (!task) {

        throw new Error(
          'Pedido no disponible o no autorizado.'
        );
      }

      // 5. VALIDAR ESTADO DEL PEDIDO

      if (task.status !== 'review') {

        throw new Error(
          'Solo puedes inspeccionar pedidos que estén en revisión.'
        );
      }

      // 6. VALIDAR RESULTADO

      validateMobileQualityResult(result);

      if (
        !canSubmitQualityInspection(
          task,
          activeOperator.id,
          current.inspections
        )
      ) {
        throw new Error(
          'Ya existe una inspección pendiente de autorización.'
        );
      }

      // 7. VALIDAR OBSERVACIONES

      const cleanObservation =
        observation.trim();

      // El operador no realiza decisiones administrativas.

      if (
        cleanObservation.length > 500
      ) {

        throw new Error(
          'La observación no puede superar los 500 caracteres.'
        );
      }

      // 8. VALIDAR METADATOS

      validateEvidenceList(
        evidence
      );

      // 9. CREAR COPIA INDEPENDIENTE

      const evidenceSnapshot =
        evidence.map(
          (item) => ({
            ...item,
          })
        );

      // 10. EVITAR REUTILIZACIÓN
      // DE EVIDENCIAS REGISTRADAS

      validateUnusedEvidence(
        evidenceSnapshot,
        current.inspections
      );

      // 11. VERIFICAR ARCHIVOS REALES

      if (
        evidenceSnapshot.length > 0
      ) {

        await verifyEvidenceFiles(
          evidenceSnapshot
        );
      }

      // 12. VERIFICAR QUE EL PROVEEDOR
      // CONTINÚA ACTIVO

      if (!mountedRef.current) {

        throw new Error(
          'La sesión cambió durante la operación.'
        );
      }

      // 13. PROCESAR INSPECCIÓN

      const inspectionResult =
        inspectTask(
          current.tasks,
          {
            taskId,

            operatorId:
              activeOperator.id,

            operatorName:
              activeOperator.fullName,

            result,

            observation:
              cleanObservation,

            evidence:
              evidenceSnapshot,
          }
        );

      // 14. ACTUALIZAR LOS TRES REGISTROS

      const updatedSnapshot:
        TaskSnapshot = {

          tasks:
            inspectionResult.tasks,

          history: [
            inspectionResult.history,
            ...current.history,
          ],

          inspections: [
            inspectionResult.inspection,
            ...current.inspections,
          ],
        };

      // 15. GUARDAR TODO CONJUNTAMENTE

      await persistSnapshot(
        updatedSnapshot
      );

      // 16. DEVOLVER INSPECCIÓN GUARDADA

      return inspectionResult.inspection;

    } catch (err) {

      console.error(
        'Error registrando inspección:',
        err
      );

      // No se modifica el estado del pedido
      // si falla la validación o el guardado.
      //
      // Las fotografías seleccionadas se
      // conservan para permitir reintentar.

      throw err;

    } finally {

      // LIBERAR BLOQUEO DE OPERACIONES

      finishSaving();
    }
  }

  // ========================================
  // EXPONER FUNCIONES A LAS PANTALLAS
  // ========================================

  return (
    <TaskContext.Provider
      value={{

        tasks:
          snapshot.tasks,

        history:
          snapshot.history,

        inspections:
          snapshot.inspections,

        isLoading,

        isSaving,

        error,

        getTask,

        getHistory,

        getInspections,

        updateStatus,

        submitInspection,

        reload,
      }}
    >
      {children}
    </TaskContext.Provider>
  );
}

// ==========================================
// HOOK PERSONALIZADO
// ==========================================

export function useTasks() {

  const context =
    useContext(TaskContext);

  if (!context) {

    throw new Error(
      'useTasks debe utilizarse dentro de TaskProvider'
    );
  }

  return context;
}
