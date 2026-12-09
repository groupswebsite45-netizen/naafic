import { ModalDialogOptions, ModalType } from '@/types/modal'

type ShowModalFn = (options: ModalDialogOptions) => Promise<any>

let globalShowModal: ShowModalFn | null = null

export function registerModalHandler(fn: ShowModalFn) {
  globalShowModal = fn
}

export function unregisterModalHandler() {
  globalShowModal = null
}

export interface DialogOptionsHelper {
  type?: ModalType
  icon?: string | React.ReactNode
  confirmText?: string
  cancelText?: string
  autoCloseMs?: number
  size?: 'sm' | 'md' | 'lg'
}

/**
 * Universal Dialog Utility.
 * Replaces browser alert(), confirm(), prompt() with modern SaaS modal dialogs.
 */
export const dialog = {
  /**
   * Show a general modal dialog and wait for user action.
   */
  show: (options: ModalDialogOptions): Promise<any> => {
    if (globalShowModal) {
      return globalShowModal(options)
    }
    // Fallback if provider not yet mounted (e.g. initial boot)
    return Promise.resolve(true)
  },

  /**
   * Replaces alert(...) with a modern Alert Modal.
   */
  alert: (title: string, description?: string | React.ReactNode, options?: DialogOptionsHelper): Promise<boolean> => {
    return dialog.show({
      title,
      description,
      type: options?.type || 'info',
      confirmText: options?.confirmText || 'OK',
      showCancel: false,
      ...options
    })
  },

  /**
   * Replaces confirm(...) with a modern Confirmation Modal.
   * Returns true if confirmed, false if cancelled.
   */
  confirm: (
    title: string,
    description?: string | React.ReactNode,
    options?: DialogOptionsHelper & { defaultType?: ModalType }
  ): Promise<boolean> => {
    return dialog.show({
      title,
      description,
      type: options?.type || 'warning',
      confirmText: options?.confirmText || 'Confirm',
      cancelText: options?.cancelText || 'Cancel',
      showCancel: true,
      ...options
    })
  },

  /**
   * Replaces prompt(...) with a modern Prompt Input Modal.
   * Returns input string if confirmed, null if cancelled.
   */
  prompt: (
    title: string,
    description?: string,
    defaultValue?: string,
    options?: DialogOptionsHelper & { placeholder?: string; label?: string }
  ): Promise<string | null> => {
    return dialog.show({
      title,
      description,
      type: options?.type || 'info',
      isPrompt: true,
      promptDefaultValue: defaultValue || '',
      promptPlaceholder: options?.placeholder || 'Enter value...',
      promptLabel: options?.label || 'Input',
      confirmText: options?.confirmText || 'Submit',
      cancelText: options?.cancelText || 'Cancel',
      showCancel: true,
      ...options
    })
  },

  /**
   * Specialized Confirmation for Deletion actions.
   * 🗑 Red theme with "Confirm Delete"
   */
  delete: (
    title: string,
    description?: string | React.ReactNode,
    options?: DialogOptionsHelper
  ): Promise<boolean> => {
    return dialog.show({
      title,
      description,
      type: 'delete',
      confirmText: options?.confirmText || 'Confirm Delete',
      cancelText: options?.cancelText || 'Cancel',
      showCancel: true,
      ...options
    })
  },

  /**
   * Specialized Error Dialog.
   * ❌ Red theme with "Close"
   */
  error: (
    title: string,
    description?: string | React.ReactNode,
    options?: DialogOptionsHelper
  ): Promise<boolean> => {
    return dialog.show({
      title,
      description,
      type: 'error',
      confirmText: options?.confirmText || 'Close',
      showCancel: false,
      ...options
    })
  },

  /**
   * Specialized Success Dialog.
   * ✅ Green theme with "Done" and auto-close (default 3s).
   */
  success: (
    title: string,
    description?: string | React.ReactNode,
    options?: DialogOptionsHelper
  ): Promise<boolean> => {
    return dialog.show({
      title,
      description,
      type: 'success',
      confirmText: options?.confirmText || 'Done',
      showCancel: false,
      autoCloseMs: options?.autoCloseMs ?? 3000,
      ...options
    })
  },

  /**
   * Specialized Warning Dialog.
   * ⚠️ Amber theme.
   */
  warning: (
    title: string,
    description?: string | React.ReactNode,
    options?: DialogOptionsHelper
  ): Promise<boolean> => {
    return dialog.show({
      title,
      description,
      type: 'warning',
      confirmText: options?.confirmText || 'Acknowledge',
      showCancel: options?.cancelText ? true : false,
      ...options
    })
  },

  /**
   * Specialized Info Dialog.
   * ℹ️ Blue theme.
   */
  info: (
    title: string,
    description?: string | React.ReactNode,
    options?: DialogOptionsHelper
  ): Promise<boolean> => {
    return dialog.show({
      title,
      description,
      type: 'info',
      confirmText: options?.confirmText || 'OK',
      showCancel: false,
      ...options
    })
  },

  /**
   * Specialized Payment Dialog.
   * 💰 Emerald theme.
   */
  payment: (
    title: string,
    description?: string | React.ReactNode,
    options?: DialogOptionsHelper
  ): Promise<boolean> => {
    return dialog.show({
      title,
      description,
      type: 'payment',
      confirmText: options?.confirmText || 'Process Payment',
      cancelText: options?.cancelText || 'Cancel',
      showCancel: true,
      ...options
    })
  },

  /**
   * Specialized Pharmacy Dialog.
   * 💊 Cyan theme.
   */
  pharmacy: (
    title: string,
    description?: string | React.ReactNode,
    options?: DialogOptionsHelper
  ): Promise<boolean> => {
    return dialog.show({
      title,
      description,
      type: 'pharmacy',
      confirmText: options?.confirmText || 'Dispense Medicine',
      cancelText: options?.cancelText || 'Cancel',
      showCancel: true,
      ...options
    })
  },

  /**
   * Specialized Security Dialog.
   * 🔒 Indigo theme.
   */
  security: (
    title: string,
    description?: string | React.ReactNode,
    options?: DialogOptionsHelper
  ): Promise<boolean> => {
    return dialog.show({
      title,
      description,
      type: 'security',
      confirmText: options?.confirmText || 'Authorize',
      cancelText: options?.cancelText || 'Cancel',
      showCancel: true,
      ...options
    })
  }
}
