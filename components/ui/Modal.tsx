'use client'

import { useEffect } from 'react'

type ModalProps = {
  title?: React.ReactNode
  onClose: () => void
  /** Enquanto true, Esc e clique fora não fecham o modal */
  busy?: boolean
  footer?: React.ReactNode
  /** Classes de largura/altura do cartão (default: max-w-md) */
  size?: string
  children?: React.ReactNode
}

export default function Modal({ title, onClose, busy, footer, size = 'max-w-md', children }: ModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, busy])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onMouseDown={() => { if (!busy) onClose() }}
    >
      <div
        onMouseDown={e => e.stopPropagation()}
        className={`bg-slate-900 border border-slate-700 rounded-xl p-6 w-full shadow-2xl flex flex-col ${size}`}
      >
        {title && <h2 className="text-base font-semibold text-white mb-1">{title}</h2>}
        {children}
        {footer && <div className="flex gap-2 mt-6 justify-end">{footer}</div>}
      </div>
    </div>
  )
}

// Botões padrão de rodapé de modal
export function ModalCancel({ onClick, disabled, children = 'Cancelar' }: { onClick: () => void; disabled?: boolean; children?: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="px-4 py-2 text-sm text-slate-400 hover:text-white border border-slate-700 hover:border-slate-600
                 disabled:opacity-50 rounded-lg transition-all"
    >
      {children}
    </button>
  )
}

export function ModalConfirm({
  onClick, disabled, variant = 'primary', autoFocus, children,
}: {
  onClick: () => void; disabled?: boolean; variant?: 'primary' | 'danger'; autoFocus?: boolean; children: React.ReactNode
}) {
  const color = variant === 'danger'
    ? 'bg-red-600 hover:bg-red-500 disabled:bg-red-600/30 text-red-50'
    : 'bg-emerald-500 hover:brightness-110 disabled:bg-emerald-500/30 text-on-accent'
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      autoFocus={autoFocus}
      className={`px-4 py-2 text-sm font-semibold rounded-lg transition-all disabled:cursor-not-allowed ${color}`}
    >
      {children}
    </button>
  )
}
