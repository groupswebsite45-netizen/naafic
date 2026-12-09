'use client'

import React, { useEffect } from 'react'

/**
 * Checks whether an element is an editable control (input, textarea, select, contenteditable, etc.)
 */
export function isEditableElement(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false
  const tagName = target.tagName.toLowerCase()
  if (tagName === 'input' || tagName === 'textarea' || tagName === 'select') return true
  if (target.isContentEditable) return true
  const ceAttr = target.getAttribute('contenteditable')
  if (ceAttr === 'true' || ceAttr === '') return true
  if (target.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""], .ui-text-selectable, .allow-select')) {
    return true
  }
  return false
}

/**
 * Global UI Text Protection Provider:
 * Protects static UI display text from being selected, copied, cut, or dragged,
 * while ensuring all editable controls (inputs, textareas, search bars, editors)
 * remain 100% functional with typing, text selection, Ctrl+A, Ctrl+C, Ctrl+X, Ctrl+V, etc.
 */
export default function UITextProtectionProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    if (typeof window === 'undefined') return

    // 1. Intercept 'copy' event
    const handleCopy = (e: ClipboardEvent) => {
      const activeEl = document.activeElement
      const target = e.target

      // Allow copying if user is inside an editable element
      if (isEditableElement(target) || isEditableElement(activeEl)) {
        return
      }

      // Check if current text selection is within an editable element
      const selection = window.getSelection()
      if (selection && selection.anchorNode) {
        const parent = selection.anchorNode instanceof HTMLElement 
          ? selection.anchorNode 
          : selection.anchorNode.parentElement
        if (isEditableElement(parent)) {
          return
        }
      }

      // Block copying protected UI text
      e.preventDefault()
    }

    // 2. Intercept 'cut' event
    const handleCut = (e: ClipboardEvent) => {
      const activeEl = document.activeElement
      const target = e.target

      // Allow cutting if user is inside an editable element
      if (isEditableElement(target) || isEditableElement(activeEl)) {
        return
      }

      // Block cutting protected UI text
      e.preventDefault()
    }

    // 3. Intercept 'dragstart' event to prevent dragging protected UI text
    const handleDragStart = (e: DragEvent) => {
      const target = e.target

      // Allow dragging if target is inside an editable field
      if (isEditableElement(target)) {
        return
      }

      // Prevent dragging static UI text
      e.preventDefault()
    }

    // 4. Intercept 'selectstart' on static UI text to prevent selection drag
    const handleSelectStart = (e: Event) => {
      const target = e.target
      if (isEditableElement(target)) {
        return // Allow selection inside inputs, textareas, editors
      }

      // If clicking/dragging on static UI text, prevent text selection
      e.preventDefault()
    }

    // 5. Intercept Ctrl+C / Ctrl+X / Cmd+C / Cmd+X on static UI text
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'c' || e.key === 'C' || e.key === 'x' || e.key === 'X')) {
        const activeEl = document.activeElement
        const target = e.target

        // Allow shortcuts inside inputs, textareas, and contenteditable
        if (isEditableElement(activeEl) || isEditableElement(target)) {
          return
        }

        const selection = window.getSelection()
        if (selection && !selection.isCollapsed) {
          const parent = selection.anchorNode instanceof HTMLElement 
            ? selection.anchorNode 
            : selection.anchorNode?.parentElement
          if (isEditableElement(parent)) {
            return
          }
          // Clear any stray selection and prevent clipboard write
          e.preventDefault()
          selection.removeAllRanges()
        }
      }
    }

    document.addEventListener('copy', handleCopy, true)
    document.addEventListener('cut', handleCut, true)
    document.addEventListener('dragstart', handleDragStart, true)
    document.addEventListener('selectstart', handleSelectStart, true)
    document.addEventListener('keydown', handleKeyDown, true)

    return () => {
      document.removeEventListener('copy', handleCopy, true)
      document.removeEventListener('cut', handleCut, true)
      document.removeEventListener('dragstart', handleDragStart, true)
      document.removeEventListener('selectstart', handleSelectStart, true)
      document.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [])

  return (
    <div className="ui-text-protected contents">
      {children}
    </div>
  )
}

/**
 * Reusable wrapper component for explicit UI protection
 */
export function UITextProtected({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`ui-text-protected ${className}`}>{children}</div>
}

/**
 * Reusable wrapper component to explicitly allow selection if needed
 */
export function UITextSelectable({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`ui-text-selectable ${className}`}>{children}</div>
}
