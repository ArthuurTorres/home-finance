import { useEffect, useRef, useState, useId, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface ManagerShellProps {
  isOpen: boolean
  onClose: () => void
  title: string
  subtitle: string
  accent: string
  icon: ReactNode
  children: ReactNode
  footer?: ReactNode
  /** largura máxima do diálogo (padrão max-w-xl) */
  maxWidth?: string
}

/** Elementos focáveis dentro do modal para o focus trap */
const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'

export function ManagerShell({
  isOpen,
  onClose,
  title,
  subtitle,
  accent,
  icon,
  children,
  footer,
  maxWidth = 'max-w-xl',
}: ManagerShellProps) {
  const titleId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const [closing, setClosing] = useState(false)

  // Fecha com animação de saída suave antes de desmontar
  const closeWithAnimation = () => {
    if (closing) return
    setClosing(true)
    setTimeout(() => onCloseRef.current(), 180)
  }

  // Focus trap + restore focus on close (apenas na abertura/fechamento, nunca a cada re-render)
  useEffect(() => {
    if (!isOpen) return

    setClosing(false)
    previousFocusRef.current = document.activeElement as HTMLElement | null

    requestAnimationFrame(() => {
      if (dialogRef.current && !dialogRef.current.contains(document.activeElement)) {
        const firstFocusable = dialogRef.current.querySelector<HTMLElement>(FOCUSABLE)
        firstFocusable?.focus()
      }
    })

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        closeWithAnimation()
        return
      }

      // Tab / Shift+Tab focus trap
      if (e.key !== 'Tab') return
      const dialog = dialogRef.current
      if (!dialog) return

      const focusableElements = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE))
      if (focusableElements.length === 0) return

      const firstEl = focusableElements[0]
      const lastEl = focusableElements[focusableElements.length - 1]

      if (e.shiftKey) {
        if (document.activeElement === firstEl) {
          e.preventDefault()
          lastEl.focus()
        }
      } else {
        if (document.activeElement === lastEl) {
          e.preventDefault()
          firstEl.focus()
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      previousFocusRef.current?.focus()
    }
  }, [isOpen])

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-md animate-fade-in transition-opacity duration-200 data-[closing=true]:opacity-0"
        data-closing={closing}
        onClick={closeWithAnimation}
        aria-hidden="true"
      />

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`relative w-full ${maxWidth} max-h-[88vh] flex flex-col rounded-2xl bg-surface border border-border shadow-2xl animate-scale-in overflow-hidden transition-all duration-200 ease-out ${
          closing ? 'opacity-0 scale-95' : ''
        }`}
      >
        <div className="relative px-6 pt-6 pb-5 border-b border-border">
          <div className="flex items-start gap-4">
            <div
              className="flex-shrink-0 w-11 h-11 rounded-xl flex items-center justify-center"
              style={{ backgroundColor: `${accent}1a`, color: accent }}
              aria-hidden="true"
            >
              {icon}
            </div>
            <div className="flex-1 min-w-0">
              <h2 id={titleId} className="text-lg font-semibold text-text-primary leading-tight">{title}</h2>
              <p className="text-xs text-text-tertiary mt-0.5">{subtitle}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center text-text-tertiary hover:text-text-primary hover:bg-surface-hover transition-colors"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-thin px-6 py-5">{children}</div>

        {footer && (
          <div className="px-6 py-4 border-t border-border bg-surface-hover/40">{footer}</div>
        )}
      </div>
    </div>
  )
}