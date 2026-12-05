export const MOBILE_ENDPOINTS = {
  tasks:
    process.env.EXPO_PUBLIC_TASKS_ENDPOINT ?? '',

  taskDetail:
    process.env.EXPO_PUBLIC_TASK_DETAIL_ENDPOINT ?? '',

  updateProduction:
    process.env.EXPO_PUBLIC_PRODUCTION_ENDPOINT ?? '',

  qr:
    process.env.EXPO_PUBLIC_QR_ENDPOINT ?? '',

  quality:
    process.env.EXPO_PUBLIC_QUALITY_ENDPOINT ?? '',

  inspections:
    process.env.EXPO_PUBLIC_INSPECTIONS_ENDPOINT ?? '',

  evidence:
    process.env.EXPO_PUBLIC_EVIDENCE_ENDPOINT ?? '',

  history:
    process.env.EXPO_PUBLIC_HISTORY_ENDPOINT ?? '',

  notifications:
    process.env.EXPO_PUBLIC_NOTIFICATIONS_ENDPOINT ?? '',

  readNotification:
    process.env.EXPO_PUBLIC_READ_NOTIFICATION_ENDPOINT ?? '',
} as const;

export type MobileEndpoint =
  keyof typeof MOBILE_ENDPOINTS;

export function getMobileEndpoint(
  name: MobileEndpoint
): string {
  const endpoint = MOBILE_ENDPOINTS[name].trim();

  if (!endpoint) {
    throw new Error(
      `El servicio ${name} todavía no está habilitado.`
    );
  }

  return endpoint;
}

export function getPendingEndpoints(): MobileEndpoint[] {
  return (
    Object.keys(MOBILE_ENDPOINTS) as MobileEndpoint[]
  ).filter(
    name => !MOBILE_ENDPOINTS[name].trim()
  );
}

export function isProductionApiConfigured(): boolean {
  return getPendingEndpoints().length === 0;
}