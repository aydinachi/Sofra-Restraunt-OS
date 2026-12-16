/**
 * Defensive Payload Sanitization & Validation matching firebase-blueprint.json limits
 */

const VALID_ID_REGEX = /^[a-zA-Z0-9_\-]+$/;

export function sanitizeId(raw: string, fallbackPrefix = 'id'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  if (!cleaned || !VALID_ID_REGEX.test(cleaned)) {
    return `${fallbackPrefix}_${Date.now()}`;
  }
  return cleaned;
}

export function clampStr(value: string | undefined | null, maxLen: number): string {
  return (value ?? '').trim().slice(0, maxLen);
}

export function clampNum(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function roundBam(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatBam(amount: number): string {
  return `${roundBam(amount).toFixed(2)} BAM`;
}

export function createEntityId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return sanitizeId(`${prefix}_${Date.now()}_${rand}`, prefix);
}

export function generateOrderCode(): string {
  const num = Math.floor(1000 + Math.random() * 8999);
  return `ORD-${num}`;
}

export function isSafeImageUrl(url: string): boolean {
  if (!url) return true;
  if (url.startsWith('/src/assets/') || url.startsWith('/assets/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
