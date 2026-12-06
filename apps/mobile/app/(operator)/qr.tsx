
import { isApiMode } from '../../src/config/api.config';

import {
  findRemoteTaskByQR,
} from '../../src/services/qr.service';

import { ROUTES as TEXTILFLOW_ROUTES } from '../../src/navigation/routes';
import {
  useCameraLifecycle,
} from '../../src/hooks/useCameraLifecycle';

import { useRef, useState } from 'react';

import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  Platform,
  ActivityIndicator,
} from 'react-native';

import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
} from 'expo-camera';

import { useRouter } from 'expo-router';

import { SafeAreaView } from
  'react-native-safe-area-context';

import {
  ScanLine,
  Camera,
  Search,
  ShieldCheck,
  X,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  RefreshCw,
} from 'lucide-react-native';

import { useAuth } from
  '../../src/context/AuthContext';

import { useTasks } from
  '../../src/context/TaskContext';

import OperatorHeader from
  '../../src/components/operator/OperatorHeader';

import OperatorNav from
  '../../src/components/operator/OperatorNav';

import TaskCard from
  '../../src/components/operator/TaskCard';

import { findTaskByQR } from
  '../../src/services/qr.service';

const C = {
  background: '#F3F5EF',
  surface: '#FAFBF5',
  primary: '#1D4352',
  secondary: '#65736F',
  accent: '#80A58F',
  green: '#D8E8CE',
  border: '#DDE3D9',
  white: '#FFFFFF',
  danger: '#A64E45',
};

export default function QRScreen() {
  const router = useRouter();

  const { operator } = useAuth();

  // CONTEXTO COMPARTIDO DE PEDIDOS

  const {
    tasks,
    getTask,
    isLoading: tasksLoading,
    error: tasksError,
    reload,
  } = useTasks();

  // PERMISOS DE CÁMARA

  const [permission, requestPermission] =
    useCameraPermissions();

  const [cameraActive, setCameraActive] =
    useState(false);

  const [cameraLoading, setCameraLoading] =
    useState(false);

  const [code, setCode] =
    useState('');

  const [error, setError] =
    useState('');

  const [notice, setNotice] =
    useState('');

  // Guardamos el ID, no una copia del pedido.
  // Así siempre mostramos su estado actualizado.

  const [taskId, setTaskId] =
    useState<string | null>(null);

  const task = taskId
    ? getTask(taskId)
    : undefined;

  const scanLock = useRef(false);

  const cameraRequestLock = useRef(false);

  // BUSCAR PEDIDO


  const [matchingTaskIds, setMatchingTaskIds] =
    useState<string[]>([]);

  const searchLock = useRef(false);


  async function searchTask(value: string) {
    if (searchLock.current) return;

    searchLock.current = true;

    try {

      let normalized = value.trim().toUpperCase();

      if (isApiMode && /^ORD-\d{6}$/.test(normalized)) {
        normalized = 'TF1:ORD:' + normalized;
      }

      await performSearchTask(normalized);

    } finally {
      searchLock.current = false;
    }
  }

  async function performSearchTask(value: string) {


    closeCamera();

    setError('');
    setNotice('');
    setTaskId(null);
    setMatchingTaskIds([]);

    if (tasksLoading) {
      setError(
        'Los pedidos todavía se están cargando. Espera un momento.'
      );

      return;
    }

    if (tasksError) {
      setError(
        'No se pudieron cargar los pedidos. Intenta nuevamente.'
      );

      return;
    }

    if (!operator) {
      setError(
        'Debes iniciar sesión para consultar un pedido.'
      );

      return;
    }

    // CORRECCIÓN DEL ERROR TS2554:
    // Ahora enviamos los tres argumentos.

    const result = isApiMode
      ? await findRemoteTaskByQR(
          value,
          operator.id
        )
      : findTaskByQR(
          value,
          operator.id,
          tasks
        );

    if (result.success) {
      if (isApiMode) {
        await reload();
      }


      if (
        'matchingTasks' in result &&
        Array.isArray(result.matchingTasks) &&
        result.matchingTasks.length > 1
      ) {
        setMatchingTaskIds(
          result.matchingTasks.map(item => item.id)
        );
        return;
      }

      setTaskId(result.task.id);

    } else {
      setError(result.message);
    }
  }

  // ACTIVAR CÁMARA

  async function activateCamera() {
    if (cameraRequestLock.current) {
      return;
    }

    setError('');
    setNotice('');
    setTaskId(null);
    setMatchingTaskIds([]);

    if (tasksLoading || tasksError) {
      setError(
        'Los pedidos todavía no están disponibles.'
      );

      return;
    }

    if (!operator) {
      setError(
        'Debes iniciar sesión.'
      );

      return;
    }

    cameraRequestLock.current = true;
    setCameraLoading(true);

    try {
      const response = permission?.granted
        ? permission
        : await requestPermission();

      if (!response.granted) {
        setError(
          'Permiso de cámara denegado. Puedes utilizar la búsqueda manual.'
        );

        return;
      }

      scanLock.current = false;

      setCameraActive(true);

    } catch {
      setError(
        'No se pudo acceder a la cámara. Utiliza la búsqueda manual.'
      );

    } finally {
      cameraRequestLock.current = false;
      setCameraLoading(false);
    }
  }

  // PROCESAR CÓDIGO ESCANEADO

  function handleScan(
    result: BarcodeScanningResult
  ) {
    if (scanLock.current) {
      return;
    }

    scanLock.current = true;

    setCameraActive(false);

    setCode(result.data);

    searchTask(result.data);
  }

  // REINICIAR ESCÁNER

  function resetScanner() {
    scanLock.current = true;

    setCameraActive(false);

    setCode('');

    setError('');

    setNotice('');

    setTaskId(null);
    setMatchingTaskIds([]);
  }

  // CERRAR CÁMARA

  function closeCamera() {
    scanLock.current = true;

    setCameraActive(false);
  }
// ==========================================
// LIBERACIÓN AUTOMÁTICA DE LA CÁMARA
// ==========================================

useCameraLifecycle(closeCamera);
  // ABRIR DETALLE DEL PEDIDO

  function openTask() {
    if (!task || tasksLoading || tasksError) {
      return;
    }

    closeCamera();

    router.push({
      pathname: TEXTILFLOW_ROUTES.orderDetail,

      params: {
        id: task.id,
      },
    });
  }

  return (
    <SafeAreaView style={styles.safeArea}>

      <View style={styles.shell}>

        {/* ENCABEZADO */}

        <OperatorHeader
          page="Escanear QR"
          onNotifications={() => {
            closeCamera();
            setNotice('');
            router.push(TEXTILFLOW_ROUTES.notifications);
          }}

        />

        {/* NAVEGACIÓN RESPONSIVE */}

        <OperatorNav
          active="qr"
          onChange={(tab) => {
            closeCamera();

            if (tab === 'home') {
              router.replace(
                TEXTILFLOW_ROUTES.home
              );
            }

            if (tab === 'tasks') {
              router.replace(
                TEXTILFLOW_ROUTES.tasks
              );
            }
          }}
        />

        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
        >

          {/* TÍTULO */}

          <View style={styles.heading}>

            <View style={styles.eyebrow}>

              <View style={styles.dot} />

              <Text style={styles.eyebrowText}>
                IDENTIFICACIÓN DE PEDIDOS
              </Text>

            </View>

            <Text style={styles.title}>
              Escanear QR
            </Text>

            <Text style={styles.description}>
              Localiza rápidamente un pedido
              escaneando su código QR.
            </Text>

          </View>

          {/* ESTADO DE CARGA */}

          {tasksLoading && (

            <View style={styles.loadingCard}>

              <ActivityIndicator
                size="small"
                color={C.primary}
              />

              <Text style={styles.loadingText}>
                Cargando pedidos asignados...
              </Text>

            </View>

          )}

          {/* ERROR DE ALMACENAMIENTO */}

          {tasksError !== '' && (

            <View style={styles.card}>

              <View style={styles.errorCard}>

                <AlertCircle
                  size={23}
                  color={C.danger}
                />

                <View style={{ flex: 1 }}>

                  <Text style={styles.errorTitle}>
                    Error al cargar pedidos
                  </Text>

                  <Text style={styles.errorText}>
                    {tasksError}
                  </Text>

                </View>

              </View>

              <Pressable
                disabled={tasksLoading}
                onPress={() => {
                  setError('');
                  void reload();
                }}
                style={styles.primaryButton}
              >

                <RefreshCw
                  size={18}
                  color={C.white}
                />

                <Text style={styles.primaryText}>
                  Reintentar
                </Text>

              </Pressable>

            </View>

          )}

          {/* ESCÁNER */}

          <View style={styles.card}>

            <View style={styles.scanner}>

              {cameraActive &&
                !tasksLoading &&
                !tasksError ? (

                <>

                  <CameraView
                    style={StyleSheet.absoluteFill}
                    facing="back"
                    barcodeScannerSettings={{
                      barcodeTypes: ['qr'],
                    }}
                    onBarcodeScanned={handleScan}
                    onMountError={() => {
                      closeCamera();

                      setError(
                        'No se pudo iniciar la cámara. Utiliza la búsqueda manual.'
                      );
                    }}
                  />

                  <Pressable
                    style={styles.closeCamera}
                    onPress={closeCamera}
                    accessibilityLabel="Cerrar cámara"
                  >

                    <X
                      size={23}
                      color={C.white}
                    />

                  </Pressable>

                  <View
                    pointerEvents="none"
                    style={styles.cameraOverlay}
                  >

                    <View style={styles.frame}>

                      <View
                        style={[
                          styles.corner,
                          styles.topLeft,
                        ]}
                      />

                      <View
                        style={[
                          styles.corner,
                          styles.topRight,
                        ]}
                      />

                      <View
                        style={[
                          styles.corner,
                          styles.bottomLeft,
                        ]}
                      />

                      <View
                        style={[
                          styles.corner,
                          styles.bottomRight,
                        ]}
                      />

                      <View
                        style={styles.scanLine}
                      />

                    </View>

                    <Text style={styles.cameraHint}>
                      Coloca el QR en el recuadro
                    </Text>

                  </View>

                </>

              ) : (

                <View style={styles.placeholder}>

                  <View style={styles.iconFrame}>

                    <ScanLine
                      size={105}
                      color={C.green}
                      strokeWidth={1.2}
                    />

                  </View>

                  <Text style={styles.scannerTitle}>
                    Escáner de pedidos
                  </Text>

                  <Text style={styles.scannerText}>
                    Coloca el código QR dentro
                    del recuadro.
                  </Text>

                </View>

              )}

            </View>

            {/* BOTÓN DE CÁMARA */}

            <Pressable
              disabled={
                tasksLoading ||
                Boolean(tasksError) ||
                cameraLoading
              }
              onPress={
                cameraActive
                  ? closeCamera
                  : activateCamera
              }
              style={({ pressed }) => [
                styles.cameraButton,

                pressed && styles.pressed,

                (
                  tasksLoading ||
                  tasksError ||
                  cameraLoading
                ) && styles.disabled,
              ]}
            >

              {cameraLoading ? (

                <ActivityIndicator
                  size="small"
                  color={C.primary}
                />

              ) : cameraActive ? (

                <X
                  size={20}
                  color={C.primary}
                />

              ) : (

                <Camera
                  size={20}
                  color={C.primary}
                />

              )}

              <Text style={styles.cameraButtonText}>

                {cameraLoading
                  ? 'Solicitando permiso...'
                  : cameraActive
                    ? 'Cerrar cámara'
                    : 'Activar cámara'}

              </Text>

            </Pressable>

            {Platform.OS === 'web' && (

              <Text style={styles.smallText}>
                En el navegador debes permitir
                el acceso a la cámara. También
                puedes buscar manualmente.
              </Text>

            )}

          </View>

          {/* BÚSQUEDA MANUAL */}

          <View style={styles.card}>

            <Text style={styles.sectionTitle}>
              Búsqueda manual
            </Text>

            <Text style={styles.description}>
              Introduce el código del pedido
              si no puedes utilizar la cámara.
            </Text>

            <Text style={styles.label}>
              Código del pedido
            </Text>

            <View style={styles.inputContainer}>

              <ScanLine
                size={20}
                color={C.accent}
              />

              <TextInput
                value={code}
                onChangeText={(value) => {
                  setCode(value);
                  setError('');
                  setTaskId(null);
    setMatchingTaskIds([]);
                }}
                placeholder={isApiMode ? "ORD-000123" : "TF-2025-048"}
                placeholderTextColor="#8A9892"
                autoCapitalize="characters"
                autoCorrect={false}
                returnKeyType="search"
                maxLength={50}
                accessibilityLabel="Código del pedido"
                onSubmitEditing={() =>
                  searchTask(code)
                }
                style={styles.input}
              />

              {code.length > 0 && (

                <Pressable
                  onPress={resetScanner}
                  accessibilityLabel="Limpiar código"
                >

                  <X
                    size={18}
                    color={C.secondary}
                  />

                </Pressable>

              )}

            </View>

            <Pressable
              disabled={
                tasksLoading ||
                Boolean(tasksError) ||
                code.trim() === ''
              }
              onPress={() => searchTask(code)}
              style={({ pressed }) => [
                styles.primaryButton,

                pressed && styles.pressed,

                (
                  tasksLoading ||
                  tasksError ||
                  code.trim() === ''
                ) && styles.disabled,
              ]}
            >

              <Search
                size={19}
                color={C.white}
              />

              <Text style={styles.primaryText}>
                Buscar pedido
              </Text>

              <ArrowRight
                size={19}
                color={C.white}
              />

            </Pressable>

          </View>

          {/* MENSAJE INFORMATIVO */}

          {notice !== '' && (

            <View style={styles.security}>

              <ShieldCheck
                size={23}
                color={C.primary}
              />

              <Text style={styles.securityText}>
                {notice}
              </Text>

            </View>

          )}


          {matchingTaskIds.length > 1 &&
            !tasksLoading &&
            !tasksError && (
            <View style={styles.card}>

              <Text style={{
                fontSize: 21,
                fontWeight: '700',
                color: C.primary,
                marginBottom: 8,
              }}>
                Pedido localizado
              </Text>

              <Text style={{
                color: C.secondary,
                fontSize: 14,
                marginBottom: 16,
              }}>
                Selecciona la tarea que deseas gestionar.
              </Text>

              {tasks
                .filter(item =>
                  matchingTaskIds.includes(item.id) &&
                  item.operatorId === operator?.id
                )
                .map(item => (
                  <View
                    key={item.id}
                    style={{ marginBottom: 12 }}
                  >
                    <TaskCard
                      task={item}
                      onPress={() => {
                        closeCamera();

                        router.push({
                          pathname: TEXTILFLOW_ROUTES.orderDetail,
                          params: { id: item.id },
                        });
                      }}
                    />
                  </View>
                ))}
            </View>
          )}

          {/* ERRORES DE BÚSQUEDA */}


          {error !== '' && (

            <View
              accessibilityLiveRegion="polite"
              style={styles.errorCard}
            >

              <AlertCircle
                size={23}
                color={C.danger}
              />

              <View style={{ flex: 1 }}>

                <Text style={styles.errorTitle}>
                  No se pudo localizar el pedido
                </Text>

                <Text style={styles.errorText}>
                  {error}
                </Text>

              </View>

            </View>

          )}

          {/* RESULTADO CORRECTO */}

          {task &&
            !tasksLoading &&
            !tasksError && (

            <View style={styles.resultContainer}>

              <View style={styles.success}>

                <CheckCircle2
                  size={24}
                  color={C.primary}
                />

                <View style={{ flex: 1 }}>

                  <Text style={styles.successTitle}>
                    Pedido encontrado
                  </Text>

                  <Text style={styles.smallText}>
                    Este pedido está asignado
                    a tu cuenta.
                  </Text>

                </View>

              </View>

              {/* TARJETA CON ESTADO ACTUALIZADO */}

              <TaskCard
                task={task}
                onPress={openTask}
              />

              {/* ABRIR DETALLE */}

              <Pressable
                onPress={openTask}
                style={({ pressed }) => [
                  styles.primaryButton,
                  pressed && styles.pressed,
                ]}
              >

                <Text style={styles.primaryText}>
                  Ver detalle del pedido
                </Text>

                <ArrowRight
                  size={20}
                  color={C.white}
                />

              </Pressable>

              {/* ESCANEAR OTRO PEDIDO */}

              <Pressable
                onPress={resetScanner}
                style={styles.resetButton}
              >

                <RefreshCw
                  size={18}
                  color={C.primary}
                />

                <Text style={styles.resetText}>
                  Escanear otro pedido
                </Text>

              </Pressable>

            </View>

          )}

          {/* SEGURIDAD */}

          <View style={styles.security}>

            <ShieldCheck
              size={25}
              color={C.accent}
            />

            <View style={{ flex: 1, gap: 5 }}>

              <Text style={styles.securityTitle}>
                Consulta segura
              </Text>

              <Text style={styles.securityText}>
                Solo puedes consultar pedidos
                asignados a tu cuenta. Escanear
                un código no modifica su estado.
              </Text>

            </View>

          </View>

          {/* PIE DE PÁGINA */}

          <View style={styles.footer}>

            <Text style={styles.smallText}>
              Textilflow · Hecho para que todo fluya.
            </Text>

            <Text style={styles.smallText}>
              MVP de producción · Demo local v0.1
            </Text>

          </View>

        </ScrollView>

      </View>

    </SafeAreaView>
  );
}

// ESTILOS DE LA INTERFAZ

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

  content: {
    padding: 20,
    paddingTop: 28,
    paddingBottom: 35,
    gap: 20,
  },

  heading: {
    gap: 10,
  },

  eyebrow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },

  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: C.accent,
  },

  eyebrowText: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.5,
    color: C.secondary,
  },

  title: {
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -1,
    color: C.primary,
  },

  description: {
    fontSize: 14,
    lineHeight: 22,
    color: C.secondary,
  },

  card: {
    backgroundColor: C.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.border,
    padding: 15,
    gap: 15,
    boxShadow:
      '0px 3px 15px rgba(29, 67, 82, 0.06)',
  },

  loadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#E5F0F3',
    borderRadius: 14,
    padding: 16,
    gap: 12,
  },

  loadingText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: C.primary,
  },

  scanner: {
    minHeight: 285,
    backgroundColor: C.primary,
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative',
  },

  placeholder: {
    minHeight: 285,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
    gap: 15,
  },

  iconFrame: {
    width: 150,
    height: 150,
    borderRadius: 20,
    backgroundColor: '#294F5D',
    alignItems: 'center',
    justifyContent: 'center',
  },

  scannerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: C.white,
    textAlign: 'center',
  },

  scannerText: {
    fontSize: 12,
    lineHeight: 19,
    color: '#D2E0E1',
    textAlign: 'center',
  },

  cameraButton: {
    minHeight: 51,
    backgroundColor: C.green,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 12,
  },

  cameraButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: C.primary,
  },

  cameraOverlay: {
    flex: 1,
    minHeight: 285,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 15,
  },

  frame: {
    width: 190,
    height: 190,
    position: 'relative',
  },

  corner: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderColor: C.green,
  },

  topLeft: {
    top: 0,
    left: 0,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderTopLeftRadius: 8,
  },

  topRight: {
    top: 0,
    right: 0,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderTopRightRadius: 8,
  },

  bottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderBottomLeftRadius: 8,
  },

  bottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: 8,
  },

  scanLine: {
    position: 'absolute',
    top: '50%',
    left: 10,
    right: 10,
    height: 2,
    backgroundColor: '#BCE7C8',
  },

  cameraHint: {
    fontSize: 12,
    color: C.white,
    backgroundColor: 'rgba(0,0,0,0.55)',
    padding: 8,
    borderRadius: 8,
  },

  closeCamera: {
    position: 'absolute',
    top: 10,
    right: 10,
    zIndex: 5,
    backgroundColor: 'rgba(0,0,0,0.5)',
    padding: 8,
    borderRadius: 20,
  },

  sectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: C.primary,
  },

  label: {
    fontSize: 13,
    fontWeight: '600',
    color: C.primary,
  },

  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.background,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 12,
    paddingHorizontal: 13,
    gap: 10,
    minHeight: 52,
  },

  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 50,
    fontSize: 15,
    color: C.primary,
  },

  primaryButton: {
    minHeight: 51,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.primary,
    borderRadius: 12,
    gap: 10,
    padding: 12,
  },

  primaryText: {
    color: C.white,
    fontSize: 14,
    fontWeight: '700',
  },

  pressed: {
    opacity: 0.8,
  },

  disabled: {
    opacity: 0.5,
  },

  smallText: {
    fontSize: 12,
    lineHeight: 19,
    color: C.secondary,
  },

  errorCard: {
    flexDirection: 'row',
    backgroundColor: '#F5E7E2',
    borderRadius: 14,
    padding: 15,
    gap: 10,
  },

  errorTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: C.danger,
    marginBottom: 5,
  },

  errorText: {
    fontSize: 12,
    lineHeight: 20,
    color: C.danger,
  },

  resultContainer: {
    gap: 13,
  },

  success: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.green,
    padding: 15,
    borderRadius: 14,
    gap: 10,
  },

  successTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: C.primary,
    marginBottom: 4,
  },

  resetButton: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 12,
    padding: 14,
    gap: 8,
  },

  resetText: {
    fontSize: 13,
    fontWeight: '600',
    color: C.primary,
  },

  security: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#E8EEE3',
    borderRadius: 14,
    padding: 16,
    gap: 10,
  },

  securityTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: C.primary,
  },

  securityText: {
    flexShrink: 1,
    fontSize: 12,
    lineHeight: 20,
    color: C.secondary,
  },

  footer: {
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingTop: 20,
    gap: 6,
  },

});
