export const DEFAULT_COUNTRY_CODE = '+91';

/**
 * Normalizes a WhatsApp mobile number into E.164 format (defaulting to Indian +91).
 * Accepts formats like: "9876543210", "98765 43210", "09876543210", "919876543210", "+91 98765-43210".
 */
export function normalizeWhatsAppNumber(raw: string, defaultCountryCode = DEFAULT_COUNTRY_CODE): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  // Remove spaces, hyphens, dots, parentheses
  const compact = trimmed.replace(/[\s\-().]+/g, '');

  if (compact.startsWith('+')) {
    return compact;
  }

  // Handle 00-prefixed international format
  if (compact.startsWith('00')) {
    return `+${compact.slice(2)}`;
  }

  const digits = compact.replace(/\D/g, '');
  if (!digits) return '';

  // Indian defaults
  if (defaultCountryCode === '+91') {
    if (digits.length === 10) {
      return `+91${digits}`;
    }
    if (digits.length === 11 && digits.startsWith('0')) {
      return `+91${digits.slice(1)}`;
    }
    if (digits.length === 12 && digits.startsWith('91')) {
      return `+${digits}`;
    }
  }

  return `${defaultCountryCode}${digits}`;
}

export interface PhoneValidationResult {
  valid: boolean;
  normalized: string;
  error: string | null;
}

/**
 * Validates a WhatsApp mobile number strictly.
 * - For +91 (India): requires exactly 10 digits starting with 6, 7, 8, or 9.
 * - For other international country codes: requires E.164 length (+ and 8..15 digits).
 */
export function validateWhatsAppNumber(raw: string): PhoneValidationResult {
  if (!raw.trim()) {
    return {
      valid: false,
      normalized: '',
      error: 'WhatsApp mobile number is required.',
    };
  }

  // Reject unexpected letters/symbols early
  if (/[^0-9+\s\-().]/.test(raw)) {
    return {
      valid: false,
      normalized: '',
      error: 'Enter digits only (optional +, spaces, or hyphens).',
    };
  }

  const normalized = normalizeWhatsAppNumber(raw);

  if (normalized.startsWith('+91')) {
    const local = normalized.slice(3);
    if (!/^[6-9]\d{9}$/.test(local)) {
      return {
        valid: false,
        normalized,
        error: 'Enter a valid 10-digit Indian mobile number starting with 6–9 (e.g. 98765 43210).',
      };
    }
    return { valid: true, normalized, error: null };
  }

  if (!/^\+[1-9]\d{7,14}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Enter a valid WhatsApp number with country code (e.g. +919876543210).',
    };
  }

  return { valid: true, normalized, error: null };
}

/**
 * Formats an E.164 WhatsApp number for clean display.
 * Example: "+919876543210" -> "+91 98765 43210"
 */
export function formatWhatsAppDisplay(phone: string | undefined | null): string {
  if (!phone) return '—';
  const normalized = normalizeWhatsAppNumber(phone);
  if (normalized.startsWith('+91') && normalized.length === 13) {
    const local = normalized.slice(3);
    return `+91 ${local.slice(0, 5)} ${local.slice(5)}`;
  }
  return normalized || phone;
}

/**
 * Returns digits-only phone string required by wa.me URLs (e.g. "919876543210").
 */
export function toWaMeDigits(phone: string | undefined | null): string {
  if (!phone) return '';
  const normalized = normalizeWhatsAppNumber(phone);
  return normalized.replace(/\D/g, '');
}

/**
 * Builds a direct WhatsApp chat URL for a tenant with an optional pre-filled message.
 */
export function buildWhatsAppChatUrl(phone: string | undefined | null, message?: string): string {
  const digits = toWaMeDigits(phone);
  const base = digits ? `https://wa.me/${digits}` : 'https://wa.me/';
  if (message && message.trim()) {
    return `${base}?text=${encodeURIComponent(message)}`;
  }
  return base;
}
