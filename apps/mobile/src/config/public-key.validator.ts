export function isPublicSupabaseKey(
  value: string
): boolean {

  const key = value.trim();

  if (!key) {
    return false;
  }

  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) {
    return true;
  }

  if (key.startsWith('sb_secret_')) {
    return false;
  }

  const parts = key.split('.');

  if (
    parts.length !== 3 ||
    parts.some(
      (part) => !/^[A-Za-z0-9_-]+$/.test(part)
    )
  ) {
    return false;
  }

  try {
    const payload = parts[1]
      .replace(/-/g, '+')
      .replace(/_/g, '/');

    const padded = payload.padEnd(
      Math.ceil(payload.length / 4) * 4,
      '='
    );

    const decoded = JSON.parse(atob(padded));

    return decoded?.role === 'anon';

  } catch {
    return false;
  }
}