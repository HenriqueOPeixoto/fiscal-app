'use client'

import { useEffect, useState } from 'react'

export const THEME_KEY = 'tema'
export type Tema = 'escuro' | 'claro'

/**
 * Script executado no <head> antes da pintura, para aplicar o tema salvo sem "piscar".
 * Padrão: escuro (o tema original do sistema).
 */
export const THEME_INIT_SCRIPT = `
try {
  if (localStorage.getItem('${THEME_KEY}') === 'claro') document.documentElement.classList.add('light');
} catch (e) {}
`

const EVENTO_TEMA = 'tema-alterado'

function temaAtual(): Tema {
  return document.documentElement.classList.contains('light') ? 'claro' : 'escuro'
}

function aplicarTema(tema: Tema) {
  document.documentElement.classList.toggle('light', tema === 'claro')
  try { localStorage.setItem(THEME_KEY, tema) } catch {}
  // Mantém em sincronia todos os botões de tema abertos na tela
  window.dispatchEvent(new Event(EVENTO_TEMA))
}

export function useTema(): [Tema, () => void] {
  const [tema, setTema] = useState<Tema>('escuro')

  useEffect(() => {
    const sync = () => setTema(temaAtual())
    sync()
    window.addEventListener(EVENTO_TEMA, sync)
    return () => window.removeEventListener(EVENTO_TEMA, sync)
  }, [])

  const alternar = () => aplicarTema(temaAtual() === 'claro' ? 'escuro' : 'claro')

  return [tema, alternar]
}

const SOL = 'M12 3v2.25m6.364.386l-1.591 1.591M21 12h-2.25m-.386 6.364l-1.591-1.591M12 18.75V21m-4.773-4.227l-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z'
const LUA = 'M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998z'

export function ThemeIcon({ tema, className = 'w-4 h-4' }: { tema: Tema; className?: string }) {
  // Mostra o ícone do tema para o qual o botão vai mudar
  return (
    <svg className={`${className} flex-shrink-0`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d={tema === 'claro' ? LUA : SOL} />
    </svg>
  )
}

/** Botão compacto (só ícone) — usado na tela de login */
export default function ThemeToggle({ className = '' }: { className?: string }) {
  const [tema, alternar] = useTema()
  return (
    <button
      onClick={alternar}
      title={tema === 'claro' ? 'Usar tema escuro' : 'Usar tema claro'}
      className={`p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-all ${className}`}
    >
      <ThemeIcon tema={tema} />
    </button>
  )
}
