/**
 * Centralized Somali Phone Number Validation & Normalization Library
 * SOMALI AMERICAN HOSPITAL Management System
 * 
 * Rules:
 * - Country Code: +252 (Fixed)
 * - Allowed Prefixes: 61, 62, 63, 64, 65, 66, 90
 * - Length: Exactly 9 digits after +252 (Total 13 characters)
 * - Regex: ^\+252(?:6[1-6]|90)\d{7}$
 * - Standard Storage Format: +25261XXXXXXX
 */

export const SOMALIA_PHONE_REGEX = /^\+252(?:6[1-6]|90)\d{7}$/
export const ALLOWED_SOMALI_PREFIXES = ['61', '62', '63', '64', '65', '66', '90']

/**
 * Normalizes any Somali phone number string into the standard format: +25261XXXXXXX
 * Strips whitespace, hyphens, parentheses, leading zeroes, and international prefixes.
 */
export function normalizeSomaliPhone(rawPhone: any): string {
  if (rawPhone === undefined || rawPhone === null) return ''
  const str = String(rawPhone).trim()
  if (!str) return ''

  // Strip all non-digit and non-plus characters
  let clean = str.replace(/[\s\-()]/g, '')

  if (clean.startsWith('+252')) {
    clean = '+252' + clean.slice(4).replace(/\D/g, '')
  } else if (clean.startsWith('00252')) {
    clean = '+252' + clean.slice(5).replace(/\D/g, '')
  } else if (clean.startsWith('252')) {
    clean = '+252' + clean.slice(3).replace(/\D/g, '')
  } else if (clean.startsWith('0')) {
    clean = '+252' + clean.slice(1).replace(/\D/g, '')
  } else {
    clean = '+252' + clean.replace(/\D/g, '')
  }

  return clean
}

/**
 * Extracts only the 9 subscriber digits (e.g. "612345678") from any raw phone format.
 */
export function extractSomaliSubscriberDigits(rawPhone: any): string {
  const normalized = normalizeSomaliPhone(rawPhone)
  if (normalized.startsWith('+252')) {
    return normalized.slice(4).slice(0, 9)
  }
  return normalized.replace(/\D/g, '').slice(0, 9)
}

export type SomaliPhoneValidationStatus = 
  | 'VALID'
  | 'EMPTY'
  | 'INVALID_PREFIX'
  | 'INVALID_LENGTH'
  | 'INVALID_FORMAT'

export interface SomaliPhoneValidationResult {
  valid: boolean
  error?: string
  value: string          // Fully normalized +25261XXXXXXX
  digitsOnly: string     // 9 digits after +252
  status: SomaliPhoneValidationStatus
}

/**
 * Authoritative Somali phone number validator
 */
export function validateSomaliPhone(rawPhone: any, isRequired = true): SomaliPhoneValidationResult {
  const str = String(rawPhone || '').trim()
  if (!str) {
    if (isRequired) {
      return {
        valid: false,
        error: 'Phone number is required.',
        value: '',
        digitsOnly: '',
        status: 'EMPTY'
      }
    }
    return {
      valid: true,
      value: '',
      digitsOnly: '',
      status: 'EMPTY'
    }
  }

  const normalized = normalizeSomaliPhone(str)
  const digitsAfter252 = normalized.startsWith('+252') ? normalized.slice(4) : normalized.replace(/\D/g, '')

  if (!digitsAfter252) {
    if (isRequired) {
      return {
        valid: false,
        error: 'Phone number is required.',
        value: '',
        digitsOnly: '',
        status: 'EMPTY'
      }
    }
    return {
      valid: true,
      value: '',
      digitsOnly: '',
      status: 'EMPTY'
    }
  }

  // 1. Check Prefix (61, 62, 63, 64, 65, 66, 90)
  if (digitsAfter252.length >= 2) {
    const prefix = digitsAfter252.slice(0, 2)
    if (!ALLOWED_SOMALI_PREFIXES.includes(prefix)) {
      return {
        valid: false,
        error: 'Phone number must begin with 61–66 or 90.',
        value: normalized,
        digitsOnly: digitsAfter252,
        status: 'INVALID_PREFIX'
      }
    }
  }

  // 2. Check Length (Must be exactly 9 digits after +252)
  if (digitsAfter252.length !== 9) {
    return {
      valid: false,
      error: 'Phone number must contain exactly 9 digits after +252.',
      value: normalized,
      digitsOnly: digitsAfter252,
      status: 'INVALID_LENGTH'
    }
  }

  // 3. Match Strict Regular Expression
  if (!SOMALIA_PHONE_REGEX.test(normalized)) {
    return {
      valid: false,
      error: 'Invalid Somali phone number format. Must be +252 followed by 61-66 or 90 and 7 digits.',
      value: normalized,
      digitsOnly: digitsAfter252,
      status: 'INVALID_FORMAT'
    }
  }

  return {
    valid: true,
    value: normalized,
    digitsOnly: digitsAfter252,
    status: 'VALID'
  }
}
