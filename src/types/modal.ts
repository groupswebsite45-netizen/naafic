import React from 'react'

export type ModalType = 
  | 'delete'
  | 'danger'
  | 'warning'
  | 'error'
  | 'success'
  | 'info'
  | 'security'
  | 'payment'
  | 'pharmacy'
  | 'user'

export interface ModalDialogOptions {
  title: string
  description?: string | React.ReactNode
  type?: ModalType
  icon?: string | React.ReactNode
  confirmText?: string
  cancelText?: string
  showCancel?: boolean
  isPrompt?: boolean
  promptDefaultValue?: string
  promptPlaceholder?: string
  promptLabel?: string
  autoCloseMs?: number
  size?: 'sm' | 'md' | 'lg'
  onConfirm?: (inputValue?: string) => Promise<boolean | void> | boolean | void
  onCancel?: () => void
  onClose?: () => void
}

export interface ActiveModalState extends ModalDialogOptions {
  id: string
  isOpen: boolean
  resolve?: (value: any) => void
}
