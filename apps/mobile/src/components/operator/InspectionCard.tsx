
import { useState } from 'react';

import {
  View,
  Text,
  Pressable,
  StyleSheet,
} from 'react-native';

import {
  ShieldCheck,
  Clock3,
  AlertCircle,
  CalendarDays,
  User,
  MessageSquare,
  Images,
  ChevronDown,
  ChevronUp,
  Lock,
} from 'lucide-react-native';

import QualityEvidencePicker from
  './QualityEvidencePicker';

import type {
  QualityInspection,
} from '../../types/quality';

// ==========================================
// COLORES Y TIPOGRAFÍA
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
// PROPIEDADES
// ==========================================

interface Props {
  inspection: QualityInspection;
  initiallyExpanded?: boolean;
}

// ==========================================
// FORMATEAR FECHA
// ==========================================

function formatDate(value: string): string {

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Fecha no disponible';
  }

  return date.toLocaleString('es-BO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

// ==========================================
// COMPONENTE PRINCIPAL
// ==========================================

export default function InspectionCard({
  inspection,
  initiallyExpanded = false,
}: Props) {

  const [expanded, setExpanded] =
    useState(initiallyExpanded);

  const approved =
    inspection.result === 'approved';

  const pending =
    inspection.result === 'pending';

  const rejected =
    inspection.result === 'rejected';

  const evidence =
    inspection.evidence ?? [];

  const evidenceCount =
    evidence.length;

  const ResultIcon =
    pending
      ? Clock3
      : approved
        ? ShieldCheck
        : AlertCircle;

  const resultColor =
    pending
      ? C.primary
      : approved
        ? C.success
        : C.danger;

  const resultBackground =
    pending
      ? C.blue
      : approved
        ? C.green
        : C.dangerLight;

  return (

    <View style={styles.card}>

      {/* ENCABEZADO */}

      <Pressable
        onPress={() =>
          setExpanded((previous) => !previous)
        }
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={styles.header}
      >

        <View
          style={[
            styles.resultIcon,
            {
              backgroundColor: resultBackground,
            },
          ]}
        >

          <ResultIcon
            size={25}
            color={resultColor}
            strokeWidth={1.8}
          />

        </View>

        <View style={styles.headerContent}>

          <Text style={styles.title}>

            {pending
              ? 'Inspección registrada'
              : approved
                ? 'Inspección aprobada'
                : 'Inspección rechazada'}

          </Text>

          <Text style={styles.date}>

            {formatDate(inspection.createdAt)}

          </Text>

          <View
            style={[
              styles.badge,
              {
                backgroundColor: resultBackground,
              },
            ]}
          >

            <Text
              style={[
                styles.badgeText,
                { color: resultColor },
              ]}
            >

              {pending
                ? 'Pendiente de autorización'
                : approved
                  ? 'Aprobado'
                  : 'Rechazado'}

            </Text>

          </View>

        </View>

        {expanded ? (

          <ChevronUp
            size={21}
            color={C.primary}
          />

        ) : (

          <ChevronDown
            size={21}
            color={C.primary}
          />

        )}

      </Pressable>

      {/* RESUMEN */}

      <View style={styles.summary}>

        <Images
          size={17}
          color={C.secondary}
        />

        <Text style={styles.summaryText}>

          {evidenceCount}{' '}

          {evidenceCount === 1
            ? 'evidencia fotográfica'
            : 'evidencias fotográficas'}

        </Text>

      </View>

      {/* DETALLE EXPANDIBLE */}

      {expanded && (

        <View style={styles.details}>

          <View style={styles.divider} />

          {/* OPERADOR RESPONSABLE */}

          <View style={styles.infoRow}>

            <View style={styles.infoIcon}>

              <User
                size={19}
                color={C.primary}
              />

            </View>

            <View style={styles.infoContent}>

              <Text style={styles.label}>
                Operador responsable
              </Text>

              <Text style={styles.value}>
                {inspection.operatorName}
              </Text>

            </View>

          </View>

          {/* FECHA DE INSPECCIÓN */}

          <View style={styles.infoRow}>

            <View style={styles.infoIcon}>

              <CalendarDays
                size={19}
                color={C.primary}
              />

            </View>

            <View style={styles.infoContent}>

              <Text style={styles.label}>
                Fecha de inspección
              </Text>

              <Text style={styles.value}>
                {formatDate(inspection.createdAt)}
              </Text>

            </View>

          </View>

          {/* OBSERVACIONES */}

          <View style={styles.observationCard}>

            <View style={styles.observationHeader}>

              <MessageSquare
                size={19}
                color={resultColor}
              />

              <Text style={styles.observationTitle}>

                {rejected
                  ? 'Motivo del rechazo'
                  : 'Observaciones'}

              </Text>

            </View>

            <Text style={styles.observationText}>

              {inspection.observation?.trim() ||
                'No se registraron observaciones.'}

            </Text>

          </View>

          {/* EVIDENCIAS FOTOGRÁFICAS */}

          <View style={styles.evidenceSection}>

            <Text style={styles.sectionTitle}>
              Evidencias fotográficas
            </Text>

            {evidenceCount > 0 ? (

              <QualityEvidencePicker
                evidence={evidence}
                onChange={() => {}}
                readOnly={true}
              />

            ) : (

              <View style={styles.emptyEvidence}>

                <Images
                  size={29}
                  color={C.accent}
                />

                <Text style={styles.emptyText}>
                  No se adjuntaron fotografías
                  en esta inspección.
                </Text>

              </View>

            )}

          </View>

          {/* REGISTRO PROTEGIDO */}

          <View style={styles.protectedCard}>

            <Lock
              size={17}
              color={C.success}
            />

            <Text style={styles.protectedText}>
              Registro de solo lectura
            </Text>

          </View>

        </View>

      )}

    </View>

  );
}

// ==========================================
// ESTILOS
// ==========================================

const styles = StyleSheet.create({

  card: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 21,
    padding: 17,
    gap: 15,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },

  resultIcon: {
    width: 49,
    height: 49,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },

  headerContent: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },

  title: {
    fontFamily: F.extraBold,
    fontSize: 15,
    lineHeight: 21,
    color: C.primary,
  },

  date: {
    fontFamily: F.medium,
    fontSize: 11,
    color: C.secondary,
  },

  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },

  badgeText: {
    fontFamily: F.bold,
    fontSize: 10,
  },

  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: C.background,
    borderRadius: 11,
    padding: 11,
  },

  summaryText: {
    fontFamily: F.medium,
    fontSize: 11,
    color: C.secondary,
  },

  details: {
    gap: 17,
  },

  divider: {
    height: 1,
    backgroundColor: C.border,
  },

  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },

  infoIcon: {
    width: 39,
    height: 39,
    backgroundColor: C.blue,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  infoContent: {
    flex: 1,
    gap: 4,
  },

  label: {
    fontFamily: F.medium,
    fontSize: 11,
    color: C.secondary,
  },

  value: {
    fontFamily: F.bold,
    fontSize: 13,
    color: C.primary,
  },

  observationCard: {
    backgroundColor: C.background,
    borderRadius: 13,
    padding: 14,
    gap: 10,
  },

  observationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  observationTitle: {
    fontFamily: F.bold,
    fontSize: 13,
    color: C.primary,
  },

  observationText: {
    fontFamily: F.medium,
    fontSize: 12,
    lineHeight: 21,
    color: C.secondary,
  },

  evidenceSection: {
    gap: 12,
  },

  sectionTitle: {
    fontFamily: F.extraBold,
    fontSize: 15,
    color: C.primary,
  },

  emptyEvidence: {
    borderWidth: 1,
    borderColor: C.border,
    borderStyle: 'dashed',
    borderRadius: 13,
    padding: 20,
    alignItems: 'center',
    gap: 10,
  },

  emptyText: {
    fontFamily: F.medium,
    fontSize: 12,
    lineHeight: 20,
    color: C.secondary,
    textAlign: 'center',
  },

  protectedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#E8EEE3',
    borderRadius: 11,
    padding: 11,
  },

  protectedText: {
    fontFamily: F.semibold,
    fontSize: 11,
    color: C.success,
  },

});
