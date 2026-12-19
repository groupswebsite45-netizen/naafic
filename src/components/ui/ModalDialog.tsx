'use client'

import React, { useEffect, useRef, useState, useCallback } from 'react'
import { ModalType, ModalDialogOptions } from '@/types/modal'

export interface ModalDialogProps extends ModalDialogOptions {
  isOpen: boolean
  onClose: () => void
  onConfirmCallback?: (inputValue?: string) => void
}

export default function ModalDialog({
  isOpen,
  title,
  description,
  type = 'info',
  icon,
  confirmText,
  cancelText,
  showCancel = false,
  isPrompt = false,
  promptDefaultValue = '',
  promptPlaceholder = 'Enter details...',
  promptLabel = 'Input',
  autoCloseMs,
  size = 'md',
  onClose,
  onConfirmCallback
}: ModalDialogProps) {
  const [promptValue, setPromptValue] = useState(promptDefaultValue)
  const [isLoading, setIsLoading] = useState(false)
  const [animateIn, setAnimateIn] = useState(false)
  const modalRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const confirmBtnRef = useRef<HTMLButtonElement>(null)

  // Reset prompt value when options change
  useEffect(() => {
    if (isOpen) {
      setPromptValue(promptDefaultValue)
      setIsLoading(false)
      // Smooth entrance animation trigger
      const timer = setTimeout(() => setAnimateIn(true), 10)
      return () => clearTimeout(timer)
    } else {
      setAnimateIn(false)
    }
  }, [isOpen, promptDefaultValue])

  // Focus management
  useEffect(() => {
    if (isOpen) {
      const focusTimer = setTimeout(() => {
        if (isPrompt && inputRef.current) {
          inputRef.current.focus()
          inputRef.current.select()
        } else if (confirmBtnRef.current) {
          confirmBtnRef.current.focus()
        }
      }, 50)
      return () => clearTimeout(focusTimer)
    }
  }, [isOpen, isPrompt])

  // Auto-close on timer (e.g. 3s for success dialogs)
  useEffect(() => {
    if (isOpen && autoCloseMs && autoCloseMs > 0) {
      const timer = setTimeout(() => {
        handleClose()
      }, autoCloseMs)
      return () => clearTimeout(timer)
    }
  }, [isOpen, autoCloseMs])

  const handleClose = useCallback(() => {
    setAnimateIn(false)
    setTimeout(() => {
      onClose()
    }, 200)
  }, [onClose])

  const handleConfirm = async () => {
    setIsLoading(true)
    try {
      if (onConfirmCallback) {
        await onConfirmCallback(isPrompt ? promptValue : undefined)
      }
      handleClose()
    } catch (err) {
      console.error('Modal confirm action error:', err)
    } finally {
      setIsLoading(false)
    }
  }

  // Keyboard navigation & accessibility (ESC to cancel, Enter to confirm, Tab trap)
  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        handleClose()
      } else if (e.key === 'Enter' && !e.shiftKey) {
        // If inside prompt input or general modal, enter triggers confirm
        if (document.activeElement?.tagName !== 'TEXTAREA') {
          e.preventDefault()
          handleConfirm()
        }
      } else if (e.key === 'Tab') {
        // Focus trap
        if (!modalRef.current) return
        const focusableElements = modalRef.current.querySelectorAll(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )
        const firstElement = focusableElements[0] as HTMLElement
        const lastElement = focusableElements[focusableElements.length - 1] as HTMLElement

        if (e.shiftKey) {
          if (document.activeElement === firstElement) {
            e.preventDefault()
            lastElement?.focus()
          }
        } else {
          if (document.activeElement === lastElement) {
            e.preventDefault()
            firstElement?.focus()
          }
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, handleClose, handleConfirm])

  if (!isOpen) return null

  // Module & Action Visual Themes
  const getModalConfig = (modalType: ModalType) => {
    switch (modalType) {
      case 'delete':
      case 'danger':
        return {
          iconEmoji: '🗑️',
          badgeBg: 'bg-rose-50 border-rose-200 text-rose-600',
          btnBg: 'bg-rose-600 hover:bg-rose-700 text-white shadow-rose-200 focus:ring-rose-400',
          defaultConfirm: 'Confirm Delete',
          titleColor: 'text-slate-900',
          borderColor: 'border-rose-100'
        }
      case 'error':
        return {
          iconEmoji: '❌',
          badgeBg: 'bg-red-50 border-red-200 text-red-600',
          btnBg: 'bg-red-600 hover:bg-red-700 text-white shadow-red-200 focus:ring-red-400',
          defaultConfirm: 'Close',
          titleColor: 'text-slate-900',
          borderColor: 'border-red-100'
        }
      case 'warning':
        return {
          iconEmoji: '⚠️',
          badgeBg: 'bg-amber-50 border-amber-200 text-amber-600',
          btnBg: 'bg-amber-600 hover:bg-amber-700 text-white shadow-amber-200 focus:ring-amber-400',
          defaultConfirm: 'Acknowledge',
          titleColor: 'text-slate-900',
          borderColor: 'border-amber-100'
        }
      case 'success':
        return {
          iconEmoji: '✅',
          badgeBg: 'bg-emerald-50 border-emerald-200 text-emerald-600',
          btnBg: 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-200 focus:ring-emerald-400',
          defaultConfirm: 'Done',
          titleColor: 'text-slate-900',
          borderColor: 'border-emerald-100'
        }
      case 'security':
        return {
          iconEmoji: '🔒',
          badgeBg: 'bg-indigo-50 border-indigo-200 text-indigo-600',
          btnBg: 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-200 focus:ring-indigo-400',
          defaultConfirm: 'Authenticate',
          titleColor: 'text-slate-900',
          borderColor: 'border-indigo-100'
        }
      case 'payment':
        return {
          iconEmoji: '💰',
          badgeBg: 'bg-emerald-50 border-emerald-200 text-emerald-600',
          btnBg: 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-200 focus:ring-emerald-400',
          defaultConfirm: 'Process Payment',
          titleColor: 'text-slate-900',
          borderColor: 'border-emerald-100'
        }
      case 'pharmacy':
        return {
          iconEmoji: '💊',
          badgeBg: 'bg-cyan-50 border-cyan-200 text-cyan-600',
          btnBg: 'bg-cyan-600 hover:bg-cyan-700 text-white shadow-cyan-200 focus:ring-cyan-400',
          defaultConfirm: 'Dispense Medicine',
          titleColor: 'text-slate-900',
          borderColor: 'border-cyan-100'
        }
      case 'user':
        return {
          iconEmoji: '👤',
          badgeBg: 'bg-purple-50 border-purple-200 text-purple-600',
          btnBg: 'bg-purple-600 hover:bg-purple-700 text-white shadow-purple-200 focus:ring-purple-400',
          defaultConfirm: 'Save User',
          titleColor: 'text-slate-900',
          borderColor: 'border-purple-100'
        }
      case 'info':
      default:
        return {
          iconEmoji: 'ℹ️',
          badgeBg: 'bg-sky-50 border-sky-200 text-sky-600',
          btnBg: 'bg-sky-600 hover:bg-sky-700 text-white shadow-sky-200 focus:ring-sky-400',
          defaultConfirm: 'OK',
          titleColor: 'text-slate-900',
          borderColor: 'border-sky-100'
        }
    }
  }

  const config = getModalConfig(type)
  const resolvedConfirmText = confirmText || config.defaultConfirm
  const resolvedCancelText = cancelText || 'Cancel'

  const sizeClass = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl'
  }[size] || 'max-w-lg'

  return (
    <div 
      className="fixed inset-0 z-[99999] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-headline"
    >
      {/* Blurred dark backdrop with smooth fade animation */}
      <div 
        onClick={handleClose}
        className={`fixed inset-0 bg-slate-950/70 backdrop-blur-sm transition-opacity duration-300 ${
          animateIn ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Main Dialog Card */}
      <div 
        ref={modalRef}
        className={`relative w-full ${sizeClass} bg-white text-slate-900 rounded-3xl shadow-2xl border ${config.borderColor} p-6 sm:p-8 transform transition-all duration-300 ease-out z-10 ${
          type === 'error' || type === 'delete' || type === 'danger' ? 'hms-shake-error' : ''
        } ${
          animateIn ? 'opacity-100 scale-100 translate-y-0' : 'opacity-0 scale-95 translate-y-3'
        }`}
      >
        {/* Close Button Top Right */}
        <button
          type="button"
          onClick={handleClose}
          className="absolute top-5 right-5 w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors focus:outline-none focus:ring-2 focus:ring-slate-400"
          aria-label="Close"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        {/* Header Icon + Title */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 mb-4">
          {/* Large colored icon inside a rounded square */}
          <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-2xl sm:text-3xl border shrink-0 shadow-xs ${config.badgeBg} ${
            type === 'success' || type === 'payment' || type === 'pharmacy' ? 'hms-success-bounce' : ''
          }`}>
            {icon || config.iconEmoji}
          </div>

          <div className="flex-1 pr-6 sm:pr-0">
            <h3 
              id="modal-headline" 
              className={`text-xl sm:text-2xl font-black tracking-tight leading-snug ${config.titleColor}`}
            >
              {title}
            </h3>
          </div>
        </div>

        {/* Description Body */}
        {description && (
          <div className="text-sm sm:text-base text-slate-600 leading-relaxed mb-6 font-medium whitespace-pre-line pl-0 sm:pl-18">
            {description}
          </div>
        )}

        {/* Prompt Input (if isPrompt is true) */}
        {isPrompt && (
          <div className="mb-6 pl-0 sm:pl-18">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5">
              {promptLabel}
            </label>
            <input
              ref={inputRef}
              type="text"
              value={promptValue}
              onChange={(e) => setPromptValue(e.target.value)}
              placeholder={promptPlaceholder}
              className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-300 rounded-xl text-sm font-semibold text-slate-900 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500 transition-all"
            />
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-col-reverse sm:flex-row items-center justify-end gap-3 pt-4 border-t border-slate-100">
          {showCancel && (
            <button
              type="button"
              onClick={handleClose}
              disabled={isLoading}
              className="w-full sm:w-auto min-h-[46px] px-6 py-3 rounded-xl border-2 border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-sm tracking-wide transition-all shadow-xs focus:outline-none focus:ring-2 focus:ring-slate-400 cursor-pointer disabled:opacity-50"
            >
              {resolvedCancelText}
            </button>
          )}

          <button
            ref={confirmBtnRef}
            type="button"
            onClick={handleConfirm}
            disabled={isLoading}
            className={`w-full sm:w-auto min-h-[46px] px-7 py-3 rounded-xl font-bold text-sm tracking-wide transition-all shadow-md focus:outline-none focus:ring-2 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 ${config.btnBg}`}
          >
            {isLoading && (
              <svg className="w-4 h-4 animate-spin text-white" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
            )}
            <span>{resolvedConfirmText}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
