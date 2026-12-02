import React, { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

const stack = []

/**
 * Dialog aksesibel: tertutup dengan Esc dan klik backdrop, fokus terkunci di
 * dalam dialog, lalu kembali ke elemen pemicu setelah ditutup.
 * @param {{ labelledBy: string, onClose: () => void, children: React.ReactNode, className?: string, align?: 'center' | 'top' | 'bottom', backdropClassName?: string }} props
 */
export default function Modal({ labelledBy, onClose, children, className = '', align = 'center', backdropClassName = '' }) {
  const dialogRef = useRef(/** @type {HTMLDivElement | null} */ (null))
  const openerRef = useRef(/** @type {HTMLElement | null} */ (null))
  const closeRef = useRef(onClose)
  const pressedBackdrop = useRef(false)

  useEffect(() => {
    closeRef.current = onClose
  })

  useEffect(() => {
    const dialog = dialogRef.current
    if (!openerRef.current) openerRef.current = /** @type {HTMLElement} */ (document.activeElement)
    const token = {}
    stack.push(token)
    document.body.style.overflow = 'hidden'
    /** @type {HTMLElement} */
    const first = dialog.querySelector('[data-autofocus]') || dialog
    first.focus({ preventScroll: true })

    const onKeyDown = (event) => {
      if (stack[stack.length - 1] !== token) return
      if (event.key === 'Escape') {
        event.preventDefault()
        closeRef.current()
        return
      }
      if (event.key !== 'Tab') return
      const items = /** @type {HTMLElement[]} */ ([...dialog.querySelectorAll(FOCUSABLE)]).filter(
        (el) => el.getClientRects().length > 0
      )
      if (items.length === 0) {
        event.preventDefault()
        return
      }
      const active = document.activeElement
      if (event.shiftKey && (active === items[0] || active === dialog)) {
        event.preventDefault()
        items[items.length - 1].focus()
      } else if (!event.shiftKey && active === items[items.length - 1]) {
        event.preventDefault()
        items[0].focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      stack.splice(stack.indexOf(token), 1)
      if (stack.length === 0) document.body.style.overflow = ''
      const opener = openerRef.current
      requestAnimationFrame(() => {
        if (opener?.isConnected) opener.focus()
      })
    }
  }, [])

  return createPortal(
    <div
      className={`sf-modal-backdrop ${align !== 'center' ? `is-${align}` : ''} ${backdropClassName}`}
      onMouseDown={(e) => {
        pressedBackdrop.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && pressedBackdrop.current) onClose()
      }}
    >
      <div ref={dialogRef} className={`sf-modal ${className}`} role="dialog" aria-modal="true" aria-labelledby={labelledBy} tabIndex={-1}>
        {children}
      </div>
    </div>,
    document.body
  )
}
