'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import {
  normalizeSomaliPhone,
  extractSomaliSubscriberDigits,
  validateSomaliPhone,
  ALLOWED_SOMALI_PREFIXES
} from '@/lib/somaliPhone'

export interface SomaliPhoneInputProps {
  value?: string
  onChange: (fullPhone: string, isValid: boolean) => void
  label?: string
  required?: boolean
  placeholder?: string
  excludeId?: number | string
  excludeType?: 'patient' | 'user' | 'supplier'
  error?: string
  disabled?: boolean
  className?: string
  id?: string
  name?: string
  showLiveBadge?: boolean
  autoCheckDuplicate?: boolean
}

export default function SomaliPhoneInput({
  value = '',
  onChange,
  label = 'Phone Number',
  required = true,
  placeholder = '61XXXXXXX',
  excludeId,
  excludeType,
  error: externalError,
  disabled = false,
  className = '',
  id,
  name,
  showLiveBadge = true,
  autoCheckDuplicate = true
}: SomaliPhoneInputProps) {
  // Extract the 9 subscriber digits from the incoming full value
  const [digits, setDigits] = useState<string>(() => extractSomaliSubscriberDigits(value))
  const [isChecking, setIsChecking] = useState<boolean>(false)
  const [isDuplicate, setIsDuplicate] = useState<boolean>(false)
  const [duplicateMessage, setDuplicateMessage] = useState<string>('')
  const [isTouched, setIsTouched] = useState<boolean>(false)
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null)

  // Keep local digits state in sync with external value prop
  useEffect(() => {
    const extracted = extractSomaliSubscriberDigits(value)
    if (extracted !== digits) {
      setDigits(extracted)
    }
  }, [value])

  // Synchronous client validation
  const fullFormattedPhone = digits ? `+252${digits}` : ''
  const syncValidation = validateSomaliPhone(fullFormattedPhone, required)

  // Check database duplicate via API debounce
  const checkDuplicate = useCallback(async (phoneToTest: string) => {
    if (!autoCheckDuplicate || !phoneToTest) {
      setIsChecking(false)
      setIsDuplicate(false)
      return
    }

    const val = validateSomaliPhone(phoneToTest, true)
    if (!val.valid) {
      setIsChecking(false)
      setIsDuplicate(false)
      return
    }

    setIsChecking(true)
    try {
      let queryUrl = `/api/v1/validate-phone?phone=${encodeURIComponent(phoneToTest)}`
      if (excludeId) queryUrl += `&excludeId=${encodeURIComponent(String(excludeId))}`
      if (excludeType) queryUrl += `&excludeType=${encodeURIComponent(excludeType)}`

      const res = await fetch(queryUrl)
      if (res.ok) {
        const data = await res.json()
        if (data.status === 'DUPLICATE' || !data.available) {
          setIsDuplicate(true)
          setDuplicateMessage(data.message || 'This phone number is already registered.')
          onChange(phoneToTest, false)
        } else {
          setIsDuplicate(false)
          setDuplicateMessage('')
          onChange(phoneToTest, true)
        }
      }
    } catch (err) {
      // Fallback on network error
    } finally {
      setIsChecking(false)
    }
  }, [autoCheckDuplicate, excludeId, excludeType, onChange])

  const handleInputChange = (rawInput: string) => {
    setIsTouched(true)
    // 1. Sanitize & extract subscriber digits automatically (handles pasted 061..., +25261..., 25261...)
    let cleanDigits = rawInput.replace(/\D/g, '')

    // If user pasted something like "252612345678" or "+252612345678"
    if (cleanDigits.startsWith('252') && cleanDigits.length > 3) {
      cleanDigits = cleanDigits.slice(3)
    } else if (cleanDigits.startsWith('0') && cleanDigits.length > 1) {
      cleanDigits = cleanDigits.slice(1)
    }

    // Limit to exactly 9 digits
    cleanDigits = cleanDigits.slice(0, 9)
    setDigits(cleanDigits)

    const nextFullNumber = cleanDigits ? `+252${cleanDigits}` : ''
    const valResult = validateSomaliPhone(nextFullNumber, required)

    // Notify parent immediately
    onChange(nextFullNumber, valResult.valid && !isDuplicate)

    // Debounce duplicate check against server
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
    if (valResult.valid && cleanDigits.length === 9) {
      setIsChecking(true)
      debounceTimerRef.current = setTimeout(() => {
        checkDuplicate(nextFullNumber)
      }, 350)
    } else {
      setIsChecking(false)
      setIsDuplicate(false)
      setDuplicateMessage('')
    }
  }

  // Determine current badge / validation status
  const getValidationFeedback = () => {
    if (!isTouched && !digits) return null

    if (!digits) {
      if (required && isTouched) {
        return {
          type: 'error',
          icon: '🔴',
          message: 'Phone number is required.'
        }
      }
      return null
    }

    if (digits.length >= 2) {
      const prefix = digits.slice(0, 2)
      if (!ALLOWED_SOMALI_PREFIXES.includes(prefix)) {
        return {
          type: 'error',
          icon: '🔴',
          message: 'Phone number must begin with 61–66 or 90.'
        }
      }
    }

    if (digits.length < 9) {
      return {
        type: 'warning',
        icon: '🔴',
        message: `Phone number must contain exactly 9 digits after +252 (${digits.length}/9)`
      }
    }

    if (isChecking) {
      return {
        type: 'loading',
        icon: '🟡',
        message: 'Checking availability...'
      }
    }

    if (isDuplicate) {
      return {
        type: 'error',
        icon: '🔴',
        message: duplicateMessage || 'This phone number is already registered.'
      }
    }

    if (syncValidation.valid) {
      return {
        type: 'success',
        icon: '🟢',
        message: 'Valid Somali Phone Number'
      }
    }

    return null
  }

  const feedback = getValidationFeedback()
  const displayError = externalError || (isTouched && feedback?.type === 'error' ? feedback.message : '')

  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <div className="flex items-center justify-between">
          <label 
            htmlFor={id || 'somali-phone-input'} 
            className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
          >
            {label} {required && <span className="text-rose-500">*</span>}
          </label>
          <span className="text-[10px] font-semibold text-sky-600 bg-sky-50 px-2 py-0.5 rounded-full border border-sky-100 flex items-center gap-1">
            <span>🇸🇴</span> Somali Number (9 Digits)
          </span>
        </div>
      )}

      {/* Main Input Container with Fixed +252 Country Code */}
      <div 
        className={`relative flex items-center bg-white border-2 rounded-xl transition-all shadow-2xs group ${
          displayError
            ? 'border-rose-400 focus-within:ring-2 focus-within:ring-rose-400 bg-rose-50/20'
            : feedback?.type === 'success'
            ? 'border-emerald-400 focus-within:ring-2 focus-within:ring-emerald-400 bg-emerald-50/10'
            : 'border-slate-300 focus-within:ring-2 focus-within:ring-sky-500 focus-within:border-sky-500'
        } ${disabled ? 'opacity-60 bg-slate-100 cursor-not-allowed' : ''}`}
      >
        {/* Fixed Country Code Badge */}
        <div className="flex items-center gap-1.5 px-3 py-2.5 bg-slate-50 border-r border-slate-200 rounded-l-lg select-none shrink-0">
          <span className="text-sm">🇸🇴</span>
          <span className="font-extrabold text-xs sm:text-sm text-slate-800 tracking-wide font-mono">
            +252
          </span>
          <span className="text-slate-300 font-bold ml-0.5">|</span>
        </div>

        {/* Subscriber Digits Input */}
        <input
          id={id || 'somali-phone-input'}
          name={name || 'phone'}
          type="tel"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="tel-national"
          value={digits}
          disabled={disabled}
          onChange={(e) => handleInputChange(e.target.value)}
          onBlur={() => setIsTouched(true)}
          placeholder={placeholder}
          maxLength={9}
          className="w-full px-3 py-2.5 text-xs sm:text-sm font-semibold font-mono text-slate-900 placeholder-slate-400 bg-transparent focus:outline-none min-w-0 tracking-wider"
        />

        {/* Status Indicator Icon */}
        <div className="pr-3 flex items-center shrink-0">
          {isChecking ? (
            <svg className="w-4 h-4 text-amber-500 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          ) : feedback?.type === 'success' ? (
            <div className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center text-xs font-bold shadow-2xs">
              ✓
            </div>
          ) : feedback?.type === 'error' ? (
            <div className="w-5 h-5 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center text-xs font-bold shadow-2xs">
              !
            </div>
          ) : digits ? (
            <span className="text-[10px] font-bold text-slate-400 font-mono">
              {digits.length}/9
            </span>
          ) : null}
        </div>
      </div>

      {/* Live Feedback Status Line */}
      {showLiveBadge && feedback && (
        <div className="flex items-center gap-1.5 pt-0.5 animate-fade-in">
          <span className="text-xs">{feedback.icon}</span>
          <span
            className={`text-xs font-semibold ${
              feedback.type === 'success'
                ? 'text-emerald-700'
                : feedback.type === 'loading'
                ? 'text-amber-700'
                : 'text-rose-600'
            }`}
          >
            {feedback.message}
          </span>
        </div>
      )}
    </div>
  )
}
