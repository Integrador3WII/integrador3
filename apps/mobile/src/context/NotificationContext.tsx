import { validateReadNotice } from '../services/operator-validation.service';

import {
  loadOperatorNotificationItems,
} from '../services/operator-data.service';

import { isApiMode } from '../config/api.config';


import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
  type ReactNode,
} from 'react';

import AsyncStorage from
  '@react-native-async-storage/async-storage';

import { useAuth } from './AuthContext';

import { useTasks } from './TaskContext';

import {
  generateNotifications,
  mergeNotifications,
  filterNotifications,
  getNotificationSummary,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from '../services/notification.service';

import type {
  OperatorNotification,
  NotificationFilter,
  NotificationSummary,
} from '../types/notification';

// ==========================================
// TIPOS DEL CONTEXTO
// ==========================================

interface NotificationSnapshot {

  assignmentDate: string;

  notifications: OperatorNotification[];
}

interface NotificationContextType {

  notifications: OperatorNotification[];

  summary: NotificationSummary;

  unreadCount: number;

  isLoading: boolean;

  isSaving: boolean;

  error: string;

  getNotifications: (
    filter?: NotificationFilter
  ) => OperatorNotification[];

  markAsRead: (
    notificationId: string
  ) => Promise<void>;

  markAllAsRead: () => Promise<void>;

  reload: () => Promise<void>;
}

// ==========================================
// CONFIGURACIÓN
// ==========================================

const STORAGE_PREFIX =
  '@textilflow/notifications/v1/';

const NotificationContext =
  createContext<
    NotificationContextType | undefined
  >(undefined);

function createEmptySnapshot():
  NotificationSnapshot {

  return {

    assignmentDate:
      new Date().toISOString(),

    notifications: [],
  };
}

// ==========================================
// PROVIDER PRINCIPAL
// ==========================================

export function NotificationProvider({
  children,
}: {
  children: ReactNode;
}) {

  const { operator } = useAuth();

  if (isApiMode) {
    return (
      <RemoteNotificationProvider
        key={operator?.id ?? 'anonymous'}
      >
        {children}
      </RemoteNotificationProvider>
    );
  }

  return (

    <OperatorNotificationProvider
      key={operator?.id ?? 'anonymous'}
    >

      {children}

    </OperatorNotificationProvider>
  );
}

// ==========================================
// PROVIDER POR OPERADOR
// ==========================================


function RemoteNotificationProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { operator } = useAuth();

  const operatorId = operator?.id;

  const [notifications, setNotifications] =
    useState<OperatorNotification[]>([]);

  const [unreadCount, setUnreadCount] =
    useState(0);

  const [isLoading, setIsLoading] =
    useState(true);

  const [error, setError] =
    useState('');

  const requestRef = useRef(0);

  async function reload() {
    const requestId = ++requestRef.current;

    setIsLoading(true);
    setError('');

    try {
      const response = operatorId
        ? await loadOperatorNotificationItems(
            operatorId
          )
        : {
            notifications: [],
            unread: 0,
            total: 0,
          };

      if (requestId === requestRef.current) {
        setNotifications(
          response.notifications
        );

        setUnreadCount(response.unread);
      }

    } catch (err) {
      if (requestId === requestRef.current) {
        setNotifications([]);
        setUnreadCount(0);

        setError(
          err instanceof Error
            ? err.message
            : 'No se pudieron cargar las notificaciones.'
        );
      }

    } finally {
      if (requestId === requestRef.current) {
        setIsLoading(false);
      }
    }
  }

  useEffect(() => {
    void reload();

    return () => {
      requestRef.current += 1;
    };
  }, [operatorId]);

  function getNotifications(
    filter: NotificationFilter = 'all'
  ): OperatorNotification[] {

    if (filter === 'unread') {
      return notifications.filter(
        item => !item.isRead
      );
    }

    if (filter === 'read') {
      return notifications.filter(
        item => item.isRead
      );
    }

    return notifications;
  }

  const summary: NotificationSummary = {
    total: notifications.length,

    unread: notifications.filter(
      item => !item.isRead
    ).length,

    read: notifications.filter(
      item => item.isRead
    ).length,

    important: notifications.filter(
      item => item.priority !== 'normal'
    ).length,
  };

  async function rejectWrite(): Promise<never> {
    throw new Error(
      'Modo de lectura. No se guardaron cambios.'
    );
  }

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        summary,
        unreadCount,

        isLoading,
        isSaving: false,
        error,

        getNotifications,

        markAsRead: async (notificationId: string) => {
          if (!operatorId) {
            throw new Error('Sesion no disponible.');
          }

          const message = await validateReadNotice(
            operatorId,
            notificationId
          );

          throw new Error(message);
        },
        markAllAsRead: async () => {
          if (!operatorId) {
            throw new Error('Sesion no disponible.');
          }

          const message = await validateReadNotice(
            operatorId
          );

          throw new Error(message);
        },

        reload,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

function OperatorNotificationProvider({
  children,
}: {
  children: ReactNode;
}) {

  const { operator } = useAuth();

  const {
    tasks,
    history,
    inspections,
    isLoading: tasksLoading,
    error: tasksError,
  } = useTasks();

  const operatorId =
    operator?.role === 'operator' &&
    operator.isActive
      ? operator.id
      : undefined;

  const storageKey =
    STORAGE_PREFIX + operatorId;

  // ========================================
  // ESTADOS
  // ========================================

  const [snapshot, setSnapshot] =
    useState<NotificationSnapshot>(
      createEmptySnapshot
    );

  const [isLoading, setIsLoading] =
    useState(true);

  const [isSaving, setIsSaving] =
    useState(false);

  const [error, setError] =
    useState('');

  const [ready, setReady] =
    useState(false);

  // ========================================
  // REFERENCIAS
  // ========================================

  const snapshotRef =
    useRef(snapshot);

  const mountedRef =
    useRef(true);

  const readyRef =
    useRef(false);

  const pendingRef =
    useRef(0);

  const queueRef =
    useRef<Promise<void>>(
      Promise.resolve()
    );

  // ========================================
  // ACTUALIZAR ESTADO
  // ========================================

  const applySnapshot = useCallback(
    (value: NotificationSnapshot) => {

      snapshotRef.current = value;

      if (mountedRef.current) {

        setSnapshot(value);
      }
    },
    []
  );

  // ========================================
  // COLA DE OPERACIONES
  // ========================================

  const enqueue = useCallback(
    (
      operation: () => Promise<void>
    ): Promise<void> => {

      pendingRef.current += 1;

      if (mountedRef.current) {

        setIsSaving(true);
      }

      const execution =
        queueRef.current.then(
          operation
        );

      const tracked =
        execution.finally(() => {

          pendingRef.current -= 1;

          if (
            mountedRef.current &&
            pendingRef.current === 0
          ) {

            setIsSaving(false);
          }
        });

      // Un error no bloquea las siguientes
      // operaciones de la cola.

      queueRef.current =
        tracked.catch(() => {});

      return tracked;
    },
    []
  );

  // ========================================
  // GUARDAR NOTIFICACIONES
  // ========================================

  const persistSnapshot = useCallback(
    async (
      value: NotificationSnapshot
    ): Promise<void> => {

      if (!operatorId) {

        throw new Error(
          'No existe una sesión activa.'
        );
      }

      if (!mountedRef.current) {

        throw new Error(
          'La sesión ya no está disponible.'
        );
      }

      try {

        await AsyncStorage.setItem(

          storageKey,

          JSON.stringify(value)
        );

        applySnapshot(value);

      } catch (err) {

        console.error(
          '[NOTIFICATIONS] Error guardando:',
          err
        );

        throw new Error(
          'No se pudieron guardar las notificaciones.'
        );
      }
    },
    [
      operatorId,
      storageKey,
      applySnapshot,
    ]
  );

  // ========================================
  // CARGAR NOTIFICACIONES
  // ========================================

  const reload = useCallback(
    async (): Promise<void> => {

      readyRef.current = false;

      if (mountedRef.current) {

        setReady(false);

        setIsLoading(true);

        setError('');
      }

      try {

        await enqueue(async () => {

          if (!operatorId) {

            applySnapshot(
              createEmptySnapshot()
            );

            return;
          }

          const saved =
            await AsyncStorage.getItem(
              storageKey
            );

          if (saved) {

            const parsed =
              JSON.parse(saved) as
                NotificationSnapshot;

            if (

              !parsed ||

              !Array.isArray(
                parsed.notifications
              ) ||

              typeof parsed.assignmentDate
                !== 'string' ||

              !Number.isFinite(
                Date.parse(
                  parsed.assignmentDate
                )
              )
            ) {

              throw new Error(
                'Datos locales de notificaciones inválidos.'
              );
            }

            const authorized =
              parsed.notifications.filter(

                (item) =>

                  item.operatorId ===
                  operatorId
              );

            // Restaurar sin duplicar eventos.

            const restored =
              mergeNotifications(

                [],

                authorized,

                operatorId
              );

            applySnapshot({

              assignmentDate:
                parsed.assignmentDate,

              notifications: restored,
            });

          } else {

            const initial =
              createEmptySnapshot();

            await persistSnapshot(
              initial
            );
          }

          if (mountedRef.current) {

            readyRef.current = true;

            setReady(true);
          }
        });

      } catch (err) {

        readyRef.current = false;

        console.error(
          '[NOTIFICATIONS] Error cargando:',
          err
        );

        if (mountedRef.current) {

          setError(
            'No se pudieron cargar las notificaciones. Intenta nuevamente.'
          );
        }

      } finally {

        if (mountedRef.current) {

          setIsLoading(false);
        }
      }
    },
    [
      operatorId,
      storageKey,
      applySnapshot,
      persistSnapshot,
      enqueue,
    ]
  );

  // ========================================
  // INICIALIZAR CONTEXTO
  // ========================================

  useEffect(() => {

    mountedRef.current = true;

    void reload();

    return () => {

      mountedRef.current = false;
    };

  }, [reload]);

  // ========================================
  // SINCRONIZACIÓN AUTOMÁTICA
  // ========================================

  useEffect(() => {

    if (

      !operatorId ||

      !ready ||

      tasksLoading ||

      tasksError
    ) {

      return;
    }

    void enqueue(async () => {

      if (

        !mountedRef.current ||

        !readyRef.current
      ) {

        return;
      }

      const current =
        snapshotRef.current;

      const generated =
        generateNotifications(

          tasks,

          history,

          inspections,

          operatorId,

          current.assignmentDate
        );

      const merged =
        mergeNotifications(

          current.notifications,

          generated,

          operatorId
        );

      // No escribir si no existen cambios.

      if (
        JSON.stringify(merged) ===
        JSON.stringify(
          current.notifications
        )
      ) {

        return;
      }

      await persistSnapshot({

        assignmentDate:
          current.assignmentDate,

        notifications: merged,
      });

      if (mountedRef.current) {

        setError('');
      }

      console.log(
        '[NOTIFICATIONS] Sincronización correcta:',
        merged.length
      );

    }).catch((err) => {

      console.error(
        '[NOTIFICATIONS] Error sincronizando:',
        err
      );

      if (mountedRef.current) {

        setError(
          'No se pudieron actualizar las notificaciones.'
        );
      }
    });

  }, [
    operatorId,
    ready,
    tasksLoading,
    tasksError,
    tasks,
    history,
    inspections,
    enqueue,
    persistSnapshot,
  ]);

  // ========================================
  // VALIDAR OPERACIONES
  // ========================================

  function validateOperation(): string {

    if (!operatorId) {

      throw new Error(
        'Debes iniciar sesión como operador activo.'
      );
    }

    if (!readyRef.current) {

      throw new Error(
        'Las notificaciones todavía no están disponibles.'
      );
    }

    return operatorId;
  }

  // ========================================
  // MARCAR UNA COMO LEÍDA
  // ========================================

  async function markAsRead(
    notificationId: string
  ): Promise<void> {

    const activeOperatorId =
      validateOperation();

    try {

      await enqueue(async () => {

        validateOperation();

        const current =
          snapshotRef.current;

        const updated =
          markNotificationAsRead(

            current.notifications,

            notificationId,

            activeOperatorId
          );

        if (
          updated ===
          current.notifications
        ) {

          return;
        }

        await persistSnapshot({

          ...current,

          notifications: updated,
        });

        if (mountedRef.current) {

          setError('');
        }
      });

    } catch (err) {

      if (mountedRef.current) {

        setError(
          'No se pudo marcar la notificación como leída.'
        );
      }

      throw err;
    }
  }

  // ========================================
  // MARCAR TODAS COMO LEÍDAS
  // ========================================

  async function markAllAsRead():
    Promise<void> {

    const activeOperatorId =
      validateOperation();

    try {

      await enqueue(async () => {

        validateOperation();

        const current =
          snapshotRef.current;

        const hasUnread =
          current.notifications.some(

            (item) =>

              item.operatorId ===
                activeOperatorId &&

              !item.isRead
          );

        if (!hasUnread) {

          return;
        }

        const updated =
          markAllNotificationsAsRead(

            current.notifications,

            activeOperatorId
          );

        await persistSnapshot({

          ...current,

          notifications: updated,
        });

        if (mountedRef.current) {

          setError('');
        }
      });

    } catch (err) {

      if (mountedRef.current) {

        setError(
          'No se pudieron marcar todas las notificaciones.'
        );
      }

      throw err;
    }
  }

  // ========================================
  // OBTENER NOTIFICACIONES
  // ========================================

  function getNotifications(
    filter: NotificationFilter = 'all'
  ): OperatorNotification[] {

    if (!operatorId) {

      return [];
    }

    return filterNotifications(

      snapshot.notifications,

      operatorId,

      filter
    );
  }

  // ========================================
  // ESTADÍSTICAS
  // ========================================

  const summary =
    getNotificationSummary(

      snapshot.notifications,

      operatorId ?? ''
    );

  // ========================================
  // PROVIDER
  // ========================================

  return (

    <NotificationContext.Provider

      value={{

        notifications:
          getNotifications(),

        summary,

        unreadCount:
          summary.unread,

        isLoading:
          isLoading || tasksLoading,

        isSaving,

        error:
          error ||
          (
            tasksError
              ? 'No se pudieron consultar los eventos de producción.'
              : ''
          ),

        getNotifications,

        markAsRead,

        markAllAsRead,

        reload,
      }}
    >

      {children}

    </NotificationContext.Provider>
  );
}

// ==========================================
// HOOK PERSONALIZADO
// ==========================================

export function useNotifications():
  NotificationContextType {

  const context =
    useContext(NotificationContext);

  if (!context) {

    throw new Error(
      'useNotifications debe utilizarse dentro de NotificationProvider.'
    );
  }

  return context;
}
