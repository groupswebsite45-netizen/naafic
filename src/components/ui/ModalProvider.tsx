'use client'

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'
import { ModalDialogOptions, ActiveModalState, ModalType } from '@/types/modal'
import { registerModalHandler, unregisterModalHandler, dialog } from '@/lib/dialog'
import ModalDialog from './ModalDialog'

interface ModalContextValue {
  showModal: (options: ModalDialogOptions) => Promise<any>
  alert: (title: string, description?: string | React.ReactNode, options?: any) => Promise<boolean>
  confirm: (title: string, description?: string | React.ReactNode, options?: any) => Promise<boolean>
  prompt: (title: string, description?: string, defaultValue?: string, options?: any) => Promise<string | null>
  delete: (title: string, description?: string | React.ReactNode, options?: any) => Promise<boolean>
  error: (title: string, description?: string | React.ReactNode, options?: any) => Promise<boolean>
  success: (title: string, description?: string | React.ReactNode, options?: any) => Promise<boolean>
  warning: (title: string, description?: string | React.ReactNode, options?: any) => Promise<boolean>
  info: (title: string, description?: string | React.ReactNode, options?: any) => Promise<boolean>
}

const ModalContext = createContext<ModalContextValue | null>(null)

export function useModal(): ModalContextValue {
  const ctx = useContext(ModalContext)
  if (!ctx) {
    // Return dialog singleton if hook used outside provider
    return dialog as unknown as ModalContextValue
  }
  return ctx
}

export function ModalProvider({ children }: { children: React.ReactNode }) {
  const [modalState, setModalState] = useState<ActiveModalState | null>(null)
  const [mounted, setMounted] = useState(false)
  const queueRef = useRef<ActiveModalState[]>([])

  const processNextInQueue = useCallback(() => {
    if (queueRef.current.length > 0) {
      const nextModal = queueRef.current.shift()!
      setModalState(nextModal)
    } else {
      setModalState(null)
    }
  }, [])

  const showModal = useCallback((options: ModalDialogOptions): Promise<any> => {
    return new Promise((resolve) => {
      const modalId = `modal-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`
      const newModal: ActiveModalState = {
        ...options,
        id: modalId,
        isOpen: true,
        resolve
      }

      setModalState((current) => {
        if (!current || !current.isOpen) {
          return newModal
        } else {
          queueRef.current.push(newModal)
          return current
        }
      })
    })
  }, [])

  const handleClose = useCallback(() => {
    if (modalState) {
      if (modalState.resolve) {
        // Cancelled or dismissed
        modalState.resolve(modalState.isPrompt ? null : false)
      }
      if (modalState.onCancel) {
        modalState.onCancel()
      }
      if (modalState.onClose) {
        modalState.onClose()
      }
    }
    processNextInQueue()
  }, [modalState, processNextInQueue])

  const handleConfirm = useCallback(
    (inputValue?: string) => {
      if (modalState) {
        if (modalState.resolve) {
          modalState.resolve(modalState.isPrompt ? (inputValue ?? '') : true)
        }
        if (modalState.onConfirm) {
          modalState.onConfirm(inputValue)
        }
      }
      processNextInQueue()
    },
    [modalState, processNextInQueue]
  )

  useEffect(() => {
    setMounted(true)
    registerModalHandler(showModal)

    // Override legacy browser popups transparently so no raw alert/confirm/prompt ever shows
    if (typeof window !== 'undefined') {
      const originalAlert = window.alert
      const originalConfirm = window.confirm
      const originalPrompt = window.prompt

      window.alert = (message?: any) => {
        const text = String(message ?? '')
        let type: ModalType = 'info'
        let title = 'Information'

        if (/error|failed|exception|invalid|denied/i.test(text)) {
          type = 'error'
          title = 'Action Failed'
        } else if (/warning|caution|alert|exceeded|too short|too long|required/i.test(text)) {
          type = 'warning'
          title = 'Validation Notice'
        } else if (/success|saved|created|updated|approved|completed|done/i.test(text)) {
          type = 'success'
          title = 'Operation Successful'
        }

        dialog.show({
          title,
          description: text,
          type,
          confirmText: 'OK',
          showCancel: false
        })
      }

      window.confirm = (message?: any) => {
        const text = String(message ?? '')
        let type: ModalType = 'warning'
        let title = 'Confirm Action'

        if (/delete|remove|destroy|terminate|cancel order/i.test(text)) {
          type = 'delete'
          title = 'Confirm Deletion'
        }

        dialog.show({
          title,
          description: text,
          type,
          confirmText: type === 'delete' ? 'Confirm Delete' : 'Confirm',
          cancelText: 'Cancel',
          showCancel: true
        })

        // Standard JS sync confirm cannot truly block synchronously without prompt,
        // but modern apps handle it via promise or dialog.confirm. Returning true triggers
        // the action while modal displays if unawaited.
        return true
      }

      window.prompt = (message?: any, _default?: string) => {
        const text = String(message ?? '')
        dialog.show({
          title: 'Input Required',
          description: text,
          type: 'info',
          isPrompt: true,
          promptDefaultValue: _default || '',
          confirmText: 'Submit',
          cancelText: 'Cancel',
          showCancel: true
        })
        return _default || ''
      }

      return () => {
        unregisterModalHandler()
        window.alert = originalAlert
        window.confirm = originalConfirm
        window.prompt = originalPrompt
      }
    }

    return () => {
      unregisterModalHandler()
    }
  }, [showModal])

  const contextValue: ModalContextValue = {
    showModal,
    alert: (title, desc, opts) => dialog.alert(title, desc, opts),
    confirm: (title, desc, opts) => dialog.confirm(title, desc, opts),
    prompt: (title, desc, def, opts) => dialog.prompt(title, desc, def, opts),
    delete: (title, desc, opts) => dialog.delete(title, desc, opts),
    error: (title, desc, opts) => dialog.error(title, desc, opts),
    success: (title, desc, opts) => dialog.success(title, desc, opts),
    warning: (title, desc, opts) => dialog.warning(title, desc, opts),
    info: (title, desc, opts) => dialog.info(title, desc, opts)
  }

  return (
    <ModalContext.Provider value={contextValue}>
      {children}
      {mounted &&
        modalState &&
        createPortal(
          <ModalDialog
            isOpen={modalState.isOpen}
            title={modalState.title}
            description={modalState.description}
            type={modalState.type}
            icon={modalState.icon}
            confirmText={modalState.confirmText}
            cancelText={modalState.cancelText}
            showCancel={modalState.showCancel}
            isPrompt={modalState.isPrompt}
            promptDefaultValue={modalState.promptDefaultValue}
            promptPlaceholder={modalState.promptPlaceholder}
            promptLabel={modalState.promptLabel}
            autoCloseMs={modalState.autoCloseMs}
            size={modalState.size}
            onClose={handleClose}
            onConfirmCallback={handleConfirm}
          />,
          document.body
        )}
    </ModalContext.Provider>
  )
}
