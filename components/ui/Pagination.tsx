'use client'

type Props = {
  pagina: number
  totalPaginas: number
  onChange: (pagina: number) => void
}

export default function Pagination({ pagina, totalPaginas, onChange }: Props) {
  if (totalPaginas <= 1) return null
  const btn = `px-3 py-1.5 text-xs text-slate-400 hover:text-white border border-slate-700
               hover:border-slate-600 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-all`
  return (
    <div className="px-5 py-3 border-t border-slate-800 flex items-center justify-between">
      <span className="text-xs text-slate-500">Página {pagina} de {totalPaginas}</span>
      <div className="flex gap-2">
        <button onClick={() => onChange(Math.max(1, pagina - 1))} disabled={pagina === 1} className={btn}>
          Anterior
        </button>
        <button onClick={() => onChange(Math.min(totalPaginas, pagina + 1))} disabled={pagina === totalPaginas} className={btn}>
          Próxima
        </button>
      </div>
    </div>
  )
}

/** Fatia a lista e corrige a página atual quando a lista encolhe */
export function paginar<T>(lista: T[], pagina: number, pageSize: number) {
  const totalPaginas = Math.max(1, Math.ceil(lista.length / pageSize))
  const paginaAtual = Math.min(pagina, totalPaginas)
  const itens = lista.slice((paginaAtual - 1) * pageSize, paginaAtual * pageSize)
  return { totalPaginas, paginaAtual, itens }
}
