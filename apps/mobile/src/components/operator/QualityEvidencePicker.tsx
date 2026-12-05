
import {
  useEffect,
  useRef,
  useState,
} from 'react';

import {
  View,
  Text,
  Image,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  Modal,
  Platform,
} from 'react-native';

import * as ImagePicker from
  'expo-image-picker';

import {
  Camera,
  Images,
  ImagePlus,
  Trash2,
  ShieldCheck,
  AlertCircle,
  X,
  Maximize2,
} from 'lucide-react-native';

import type {
  QualityEvidence,
  QualityEvidenceSource,
} from '../../types/quality';

import {
  EVIDENCE_SOURCE_LABELS,
} from '../../types/quality';

import {
  createEvidence,
  removeEvidence,
  getEvidencePreview,
  releaseEvidencePreview,
  formatEvidenceSize,
  validateEvidenceCount,
  MAX_EVIDENCE_FILES,
} from '../../services/evidence.service';

// ==========================================
// COLORES DE TEXTILFLOW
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
};

// ==========================================
// TIPOGRAFÍA
// ==========================================

const F = {
  regular: 'Manrope_400Regular',

  medium: 'Manrope_500Medium',

  semibold: 'Manrope_600SemiBold',

  bold: 'Manrope_700Bold',

  extraBold: 'Manrope_800ExtraBold',
};

// ==========================================
// PROPIEDADES DEL COMPONENTE
// ==========================================

interface QualityEvidencePickerProps {
  evidence: QualityEvidence[];

  onChange: (
    evidence: QualityEvidence[]
  ) => void;

  disabled?: boolean;

  readOnly?: boolean;

  onBusyChange?: (
    busy: boolean
  ) => void;
}

// ==========================================
// COMPONENTE PRINCIPAL
// ==========================================

export default function QualityEvidencePicker({
  evidence,

  onChange,

  disabled = false,

  readOnly = false,

  onBusyChange,

}: QualityEvidencePickerProps) {

  // ESTADOS PRINCIPALES

  const [isProcessing, setIsProcessing] =
    useState(false);

  const [error, setError] =
    useState('');

  const [selectedEvidence, setSelectedEvidence] =
    useState<QualityEvidence | null>(null);

  // REFERENCIAS DE CONTROL

  const processingRef =
    useRef(false);

  const mountedRef =
    useRef(true);

  const evidenceRef =
    useRef(evidence);

  evidenceRef.current = evidence;

  useEffect(() => {

    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
    };

  }, []);

  // ESTADO DE DISPONIBILIDAD

  const isFull =
    evidence.length >= MAX_EVIDENCE_FILES;

  const actionsDisabled =
    disabled ||
    readOnly ||
    isProcessing;

  const addDisabled =
    actionsDisabled ||
    isFull;

  // ========================================
  // CONTROL DE OPERACIONES
  // ========================================

  function startProcessing(): boolean {

    if (
      processingRef.current ||
      disabled ||
      readOnly
    ) {
      return false;
    }

    processingRef.current = true;

    setIsProcessing(true);

    setError('');

    onBusyChange?.(true);

    return true;
  }

  function finishProcessing(): void {

    processingRef.current = false;

    if (mountedRef.current) {

      setIsProcessing(false);

      onBusyChange?.(false);
    }
  }

  // ========================================
  // ACTUALIZAR LISTA
  // ========================================

  function updateEvidence(
    nextEvidence: QualityEvidence[]
  ): void {

    evidenceRef.current =
      nextEvidence;

    onChange(nextEvidence);
  }

  // ========================================
  // SELECCIONAR FOTOGRAFÍA
  // ========================================

  async function handleAddEvidence(
    source: QualityEvidenceSource
  ): Promise<void> {

    if (
      addDisabled ||
      !startProcessing()
    ) {
      return;
    }

    let createdEvidence:
      QualityEvidence | null = null;

    let accepted = false;

    try {

      validateEvidenceCount(
        evidenceRef.current.length,
        1
      );

      let pickerResult:
        ImagePicker.ImagePickerResult;

      // ====================================
      // CAPTURAR DESDE CÁMARA
      // ====================================

      if (source === 'camera') {

        if (Platform.OS !== 'web') {

          const permission =
            await ImagePicker
              .requestCameraPermissionsAsync();

          if (!permission.granted) {

            throw new Error(
              'Debes permitir el acceso a la cámara para tomar fotografías.'
            );
          }
        }

        pickerResult =
          await ImagePicker.launchCameraAsync({
            mediaTypes: ['images'],

            allowsEditing: false,

            quality: 0.8,

            base64: false,

            exif: false,
          });

      } else {

        // ==================================
        // SELECCIONAR DESDE GALERÍA
        // ==================================

        pickerResult =
          await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],

            allowsEditing: false,

            allowsMultipleSelection: false,

            quality: 0.8,

            base64: false,

            exif: false,
          });
      }

      // CANCELACIÓN DEL USUARIO

      if (pickerResult.canceled) {
        return;
      }

      const asset =
        pickerResult.assets?.[0];

      if (!asset) {

        throw new Error(
          'No se recibió ninguna fotografía.'
        );
      }

      // ====================================
      // VALIDAR Y ALMACENAR FOTOGRAFÍA
      // ====================================

      createdEvidence =
        await createEvidence(
          asset,
          source
        );

      // COMPROBAR QUE LA PANTALLA
      // CONTINÚA DISPONIBLE

      if (!mountedRef.current) {
        return;
      }

      validateEvidenceCount(
        evidenceRef.current.length,
        1
      );

      // AGREGAR A LA LISTA

      updateEvidence([
        ...evidenceRef.current,

        createdEvidence,
      ]);

      accepted = true;

    } catch (err) {

      if (mountedRef.current) {

        setError(
          err instanceof Error
            ? err.message
            : 'No se pudo agregar la fotografía.'
        );
      }

    } finally {

      // LIMPIAR ARCHIVOS QUE NO FUERON
      // INCORPORADOS A LA LISTA

      if (
        createdEvidence &&
        !accepted
      ) {

        try {

          await removeEvidence(
            createdEvidence
          );

        } catch (cleanupError) {

          console.error(
            'Error limpiando fotografía:',
            cleanupError
          );
        }
      }

      finishProcessing();
    }
  }

  // ========================================
  // ELIMINAR FOTOGRAFÍA
  // ========================================

  async function handleRemoveEvidence(
    item: QualityEvidence
  ): Promise<void> {

    if (
      actionsDisabled ||
      !startProcessing()
    ) {
      return;
    }

    try {

      // ELIMINAR ARCHIVO ALMACENADO

      await removeEvidence(item);

      if (!mountedRef.current) {
        return;
      }

      // ACTUALIZAR LISTA

      updateEvidence(
        evidenceRef.current.filter(
          (photo) =>
            photo.id !== item.id
        )
      );

      if (
        selectedEvidence?.id === item.id
      ) {

        setSelectedEvidence(null);
      }

    } catch (err) {

      if (mountedRef.current) {

        setError(
          err instanceof Error
            ? err.message
            : 'No se pudo eliminar la fotografía.'
        );
      }

    } finally {

      finishProcessing();
    }
  }

  // ========================================
  // INTERFAZ PRINCIPAL
  // ========================================

  return (
    <View style={styles.container}>

      {/* ENCABEZADO */}

      <View style={styles.sectionHeader}>

        <View style={styles.headerIcon}>

          <Camera
            size={23}
            color={C.primary}
            strokeWidth={1.8}
          />

        </View>

        <View style={styles.headerText}>

          <Text style={styles.sectionTitle}>
            Evidencias fotográficas
          </Text>

          <Text style={styles.sectionSubtitle}>
            Respaldo visual de la inspección
          </Text>

        </View>

      </View>

      {/* SELECTOR DE FOTOGRAFÍAS */}

      {!readOnly && (

        <View style={styles.uploadCard}>

          <View style={styles.uploadIcon}>

            <ImagePlus
              size={32}
              color={C.primary}
              strokeWidth={1.6}
            />

          </View>

          <Text style={styles.uploadTitle}>
            Añadir fotografías
          </Text>

          <Text style={styles.uploadDescription}>
            Captura o selecciona imágenes
            que respalden el control de calidad.
          </Text>

          <View style={styles.buttonRow}>

            {/* BOTÓN CÁMARA */}

            <Pressable
              disabled={addDisabled}
              accessibilityRole="button"
              accessibilityLabel="Tomar fotografía"
              style={({ pressed }) => [
                styles.cameraButton,

                addDisabled &&
                  styles.disabledButton,

                pressed &&
                  styles.pressedButton,
              ]}
              onPress={() => {
                void handleAddEvidence('camera');
              }}
            >

              <Camera
                size={21}
                color={C.white}
              />

              <Text style={styles.cameraButtonText}>
                Tomar foto
              </Text>

            </Pressable>

            {/* BOTÓN GALERÍA */}

            <Pressable
              disabled={addDisabled}
              accessibilityRole="button"
              accessibilityLabel="Seleccionar fotografía"
              style={({ pressed }) => [
                styles.galleryButton,

                addDisabled &&
                  styles.disabledButton,

                pressed &&
                  styles.pressedButton,
              ]}
              onPress={() => {
                void handleAddEvidence('gallery');
              }}
            >

              <Images
                size={21}
                color={C.primary}
              />

              <Text style={styles.galleryButtonText}>
                Galería
              </Text>

            </Pressable>

          </View>

          <Text style={styles.fileRules}>
            JPEG o PNG · Máximo 5 MiB por imagen
          </Text>

          {Platform.OS === 'web' && (

            <Text style={styles.webHint}>
              La cámara depende de la compatibilidad
              del navegador. Puedes utilizar la galería.
            </Text>

          )}

          {/* INDICADOR DE PROCESAMIENTO */}

          {isProcessing && (

            <View style={styles.processingBox}>

              <ActivityIndicator
                size="small"
                color={C.primary}
              />

              <Text style={styles.processingText}>
                Procesando fotografía...
              </Text>

            </View>

          )}

          {/* LÍMITE ALCANZADO */}

          {isFull && (

            <Text style={styles.limitText}>
              Alcanzaste el máximo de fotografías.
            </Text>

          )}

        </View>

      )}

      {/* CONTADOR DE FOTOGRAFÍAS */}

      <View style={styles.counterRow}>

        <Text style={styles.counterLabel}>
          Fotografías adjuntas
        </Text>

        <View style={styles.counterBadge}>

          <Text style={styles.counterText}>

            {evidence.length} / {MAX_EVIDENCE_FILES}

          </Text>

        </View>

      </View>

      {/* ESTADO VACÍO */}

      {evidence.length === 0 && (

        <View style={styles.emptyCard}>

          <Images
            size={28}
            color={C.accent}
            strokeWidth={1.6}
          />

          <Text style={styles.emptyTitle}>
            Sin fotografías adjuntas
          </Text>

          <Text style={styles.emptyDescription}>

            {readOnly
              ? 'Esta inspección no contiene evidencias.'
              : 'Las fotografías aparecerán aquí.'}

          </Text>

        </View>

      )}

      {/* LISTA DE FOTOGRAFÍAS */}

      {evidence.length > 0 && (

        <View style={styles.evidenceGrid}>

          {evidence.map((item, index) => (

            <EvidenceCard
              key={item.id}
              evidence={item}
              index={index}
              disabled={actionsDisabled}
              readOnly={readOnly}
              onPreview={() => {
                setSelectedEvidence(item);
              }}
              onRemove={() => {
                void handleRemoveEvidence(item);
              }}
            />

          ))}

        </View>

      )}

      {/* MENSAJE DE ERROR */}

      {error.length > 0 && (

        <View style={styles.errorBox}>

          <AlertCircle
            size={20}
            color={C.danger}
          />

          <Text style={styles.errorText}>
            {error}
          </Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cerrar mensaje"
            onPress={() => {
              setError('');
            }}
          >

            <X
              size={18}
              color={C.danger}
            />

          </Pressable>

        </View>

      )}

      {/* INFORMACIÓN */}

      {!readOnly && (

        <View style={styles.infoBox}>

          <ShieldCheck
            size={22}
            color={C.primary}
            strokeWidth={1.8}
          />

          <Text style={styles.infoText}>
            Las fotografías quedarán asociadas
            a esta inspección cuando registres
            el resultado.
          </Text>

        </View>

      )}

      {/* MODAL DE VISTA PREVIA */}

      <Modal
        visible={selectedEvidence !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setSelectedEvidence(null);
        }}
      >

        <View style={styles.modalOverlay}>

          <View style={styles.modalCard}>

            <View style={styles.modalHeader}>

              <Text style={styles.modalTitle}>
                Evidencia fotográfica
              </Text>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cerrar fotografía"
                style={styles.closeButton}
                onPress={() => {
                  setSelectedEvidence(null);
                }}
              >

                <X
                  size={23}
                  color={C.primary}
                />

              </Pressable>

            </View>

            {selectedEvidence && (

              <>

                <EvidenceImage
                  evidence={selectedEvidence}
                  expanded
                />

                <View style={styles.modalDetails}>

                  <Text style={styles.modalDetailText}>

                    Formato: {
                      selectedEvidence.mimeType
                    }

                  </Text>

                  <Text style={styles.modalDetailText}>

                    Tamaño: {
                      formatEvidenceSize(
                        selectedEvidence.size
                      )
                    }

                  </Text>

                  <Text style={styles.modalDetailText}>

                    Origen: {
                      selectedEvidence.source
                        ? EVIDENCE_SOURCE_LABELS[
                            selectedEvidence.source
                          ]
                        : 'No especificado'
                    }

                  </Text>

                </View>

              </>

            )}

            <Pressable
              style={styles.modalButton}
              accessibilityRole="button"
              onPress={() => {
                setSelectedEvidence(null);
              }}
            >

              <Text style={styles.modalButtonText}>
                Cerrar vista previa
              </Text>

            </Pressable>

          </View>

        </View>

      </Modal>

    </View>
  );
}

// ==========================================
// PROPIEDADES DE TARJETA
// ==========================================

interface EvidenceCardProps {

  evidence: QualityEvidence;

  index: number;

  disabled: boolean;

  readOnly: boolean;

  onPreview: () => void;

  onRemove: () => void;
}

// ==========================================
// TARJETA DE FOTOGRAFÍA
// ==========================================

function EvidenceCard({
  evidence,

  index,

  disabled,

  readOnly,

  onPreview,

  onRemove,

}: EvidenceCardProps) {

  const evidenceNumber =
    String(index + 1).padStart(2, '0');

  return (

    <View style={styles.evidenceCard}>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          `Ampliar evidencia ${evidenceNumber}`
        }
        onPress={onPreview}
        style={styles.imageWrapper}
      >

        <EvidenceImage
          evidence={evidence}
        />

        <View style={styles.expandButton}>

          <Maximize2
            size={15}
            color={C.white}
          />

        </View>

      </Pressable>

      <View style={styles.evidenceContent}>

        <View style={styles.evidenceTitleRow}>

          <Text
            style={styles.evidenceTitle}
            numberOfLines={1}
          >

            Evidencia {evidenceNumber}

          </Text>

          {!readOnly && (

            <Pressable
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel={
                `Eliminar evidencia ${evidenceNumber}`
              }
              style={[
                styles.deleteButton,

                disabled &&
                  styles.disabledButton,
              ]}
              onPress={onRemove}
            >

              <Trash2
                size={17}
                color={C.danger}
              />

            </Pressable>

          )}

        </View>

        <Text style={styles.evidenceMeta}>

          {formatEvidenceSize(
            evidence.size
          )}

        </Text>

        <Text style={styles.evidenceMeta}>

          {evidence.source
            ? EVIDENCE_SOURCE_LABELS[
                evidence.source
              ]
            : 'Fotografía'}

        </Text>

      </View>

    </View>
  );
}

// ==========================================
// PROPIEDADES DE IMAGEN
// ==========================================

interface EvidenceImageProps {

  evidence: QualityEvidence;

  expanded?: boolean;
}

// ==========================================
// IMAGEN MULTIPLATAFORMA
// ==========================================

function EvidenceImage({
  evidence,

  expanded = false,

}: EvidenceImageProps) {

  const [previewUri, setPreviewUri] =
    useState<string | null>(null);

  const [isLoading, setIsLoading] =
    useState(true);

  const [hasError, setHasError] =
    useState(false);

  // RECUPERAR FOTOGRAFÍA ALMACENADA

  useEffect(() => {

    let active = true;

    let resolvedUri: string | null = null;

    setPreviewUri(null);

    setIsLoading(true);

    setHasError(false);

    async function loadImage() {

      try {

        const uri =
          await getEvidencePreview(
            evidence
          );

        if (!active) {

          releaseEvidencePreview(uri);

          return;
        }

        resolvedUri = uri;

        setPreviewUri(uri);

      } catch (err) {

        console.error(
          'Error recuperando evidencia:',
          err
        );

        if (active) {
          setHasError(true);
        }

      } finally {

        if (active) {
          setIsLoading(false);
        }
      }
    }

    void loadImage();

    return () => {

      active = false;

      // LIBERAR URL TEMPORAL DE WEB

      if (resolvedUri) {

        releaseEvidencePreview(
          resolvedUri
        );
      }
    };

  }, [
    evidence.id,

    evidence.uri,

    evidence.storage,
  ]);

  const imageStyle = expanded
    ? styles.expandedImage
    : styles.thumbnail;

  // ESTADO DE CARGA

  if (isLoading) {

    return (

      <View style={[
        imageStyle,

        styles.imagePlaceholder,
      ]}>

        <ActivityIndicator
          size="small"
          color={C.primary}
        />

      </View>

    );
  }

  // ERROR DE IMAGEN

  if (
    hasError ||
    !previewUri
  ) {

    return (

      <View style={[
        imageStyle,

        styles.imagePlaceholder,
      ]}>

        <AlertCircle
          size={24}
          color={C.danger}
        />

        <Text style={styles.imageErrorText}>
          Imagen no disponible
        </Text>

      </View>

    );
  }

  // MOSTRAR IMAGEN

  return (

    <Image
      source={{
        uri: previewUri,
      }}
      style={imageStyle}
      resizeMode={
        expanded
          ? 'contain'
          : 'cover'
      }
      accessibilityLabel="Fotografía de inspección"
      onError={() => {
        setHasError(true);
      }}
    />

  );
}

// ==========================================
// ESTILOS
// ==========================================

const styles = StyleSheet.create({

  container: {
    gap: 15,
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },

  headerIcon: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: C.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },

  headerText: {
    flex: 1,
    gap: 3,
  },

  sectionTitle: {
    fontFamily: F.extraBold,
    fontSize: 17,
    color: C.primary,
  },

  sectionSubtitle: {
    fontFamily: F.medium,
    fontSize: 12,
    color: C.secondary,
  },

  uploadCard: {
    backgroundColor: C.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: C.border,
    padding: 18,
    alignItems: 'center',
    gap: 12,
  },

  uploadIcon: {
    width: 68,
    height: 68,
    borderRadius: 22,
    backgroundColor: C.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },

  uploadTitle: {
    fontFamily: F.extraBold,
    fontSize: 17,
    color: C.primary,
    textAlign: 'center',
  },

  uploadDescription: {
    fontFamily: F.medium,
    fontSize: 13,
    lineHeight: 21,
    color: C.secondary,
    textAlign: 'center',
    maxWidth: 290,
  },

  buttonRow: {
    width: '100%',
    flexDirection: 'row',
    gap: 10,
    marginTop: 5,
  },

  cameraButton: {
    flex: 1,
    minHeight: 58,
    borderRadius: 15,
    backgroundColor: C.primary,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 6,
  },

  cameraButtonText: {
    fontFamily: F.bold,
    fontSize: 12,
    color: C.white,
  },

  galleryButton: {
    flex: 1,
    minHeight: 58,
    borderRadius: 15,
    backgroundColor: C.green,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 6,
  },

  galleryButtonText: {
    fontFamily: F.bold,
    fontSize: 12,
    color: C.primary,
  },

  disabledButton: {
    opacity: 0.45,
  },

  pressedButton: {
    opacity: 0.8,
  },

  fileRules: {
    fontFamily: F.medium,
    fontSize: 11,
    color: C.secondary,
    textAlign: 'center',
  },

  webHint: {
    fontFamily: F.regular,
    fontSize: 11,
    lineHeight: 17,
    color: C.secondary,
    textAlign: 'center',
  },

  processingBox: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 12,
    backgroundColor: C.blue,
    borderRadius: 12,
  },

  processingText: {
    fontFamily: F.semibold,
    fontSize: 12,
    color: C.primary,
  },

  limitText: {
    fontFamily: F.semibold,
    fontSize: 12,
    color: C.secondary,
    textAlign: 'center',
  },

  counterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  counterLabel: {
    fontFamily: F.bold,
    fontSize: 13,
    color: C.primary,
  },

  counterBadge: {
    backgroundColor: C.green,
    borderRadius: 20,
    paddingHorizontal: 13,
    paddingVertical: 6,
  },

  counterText: {
    fontFamily: F.extraBold,
    fontSize: 12,
    color: C.primary,
  },

  emptyCard: {
    minHeight: 125,
    borderRadius: 18,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: C.border,
    backgroundColor: C.surface,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
    gap: 7,
  },

  emptyTitle: {
    fontFamily: F.bold,
    fontSize: 13,
    color: C.primary,
    textAlign: 'center',
  },

  emptyDescription: {
    fontFamily: F.medium,
    fontSize: 12,
    color: C.secondary,
    textAlign: 'center',
  },

  evidenceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },

  evidenceCard: {
    width: '48%',
    backgroundColor: C.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border,
    overflow: 'hidden',
  },

  imageWrapper: {
    position: 'relative',
  },

  thumbnail: {
    width: '100%',
    height: 125,
    backgroundColor: C.blue,
  },

  expandButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: 'rgba(29,67,82,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  evidenceContent: {
    padding: 10,
    gap: 3,
  },

  evidenceTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },

  evidenceTitle: {
    flex: 1,
    fontFamily: F.bold,
    fontSize: 12,
    color: C.primary,
  },

  evidenceMeta: {
    fontFamily: F.medium,
    fontSize: 11,
    color: C.secondary,
  },

  deleteButton: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: C.dangerLight,
    alignItems: 'center',
    justifyContent: 'center',
  },

  imagePlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    padding: 8,
  },

  imageErrorText: {
    fontFamily: F.medium,
    fontSize: 11,
    color: C.danger,
    textAlign: 'center',
  },

  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.dangerLight,
    borderRadius: 14,
    padding: 13,
    gap: 9,
  },

  errorText: {
    flex: 1,
    fontFamily: F.semibold,
    fontSize: 12,
    lineHeight: 19,
    color: C.danger,
  },

  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.blue,
    borderRadius: 15,
    padding: 14,
    gap: 10,
  },

  infoText: {
    flex: 1,
    fontFamily: F.medium,
    fontSize: 12,
    lineHeight: 19,
    color: C.primary,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,30,36,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },

  modalCard: {
    width: '100%',
    maxWidth: 500,
    backgroundColor: C.surface,
    borderRadius: 24,
    padding: 18,
    gap: 16,
  },

  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },

  modalTitle: {
    flex: 1,
    fontFamily: F.extraBold,
    fontSize: 17,
    color: C.primary,
  },

  closeButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: C.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },

  expandedImage: {
    width: '100%',
    height: 280,
    borderRadius: 15,
    backgroundColor: C.blue,
  },

  modalDetails: {
    gap: 5,
  },

  modalDetailText: {
    fontFamily: F.medium,
    fontSize: 12,
    color: C.secondary,
  },

  modalButton: {
    backgroundColor: C.primary,
    borderRadius: 15,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },

  modalButtonText: {
    fontFamily: F.bold,
    fontSize: 13,
    color: C.white,
  },

});
