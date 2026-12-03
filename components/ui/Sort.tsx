'use client'

import { useState } from 'react'

export type SortConfig = { key: string; direction: 'asc' | 'desc' }

/**
 * Ordenação client-side. `numericKeys` usa comparação "natural" (ex.: pedidos "10" > "9").
 */
export function useSort<T>(
  lista: T[],
  getSortValue: (item: T, key: string) => string | number,
  numericKeys: string[] = [],
) {
  const [sortConfig, setSortConfig] = useState<SortConfig>({ key: '', direction: 'asc' })

  function handleSort(key: string) {
    setSortConfig(prev => prev.key === key
      ? { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' }
      : { key, direction: 'asc' })
  }

  const sorted = sortConfig.key
    ? [...lista].sort((a, b) => {
        const av = getSortValue(a, sortConfig.key)
        const bv = getSortValue(b, sortConfig.key)
        const cmp = typeof av === 'number' && typeof bv === 'number'
          ? av - bv
          : String(av).localeCompare(String(bv), 'pt-BR', { numeric: numericKeys.includes(sortConfig.key) })
        return sortConfig.direction === 'asc' ? cmp : -cmp
      })
    : lista

  return { sorted, sortConfig, handleSort }
}

export function SortIcon({ column, sortConfig }: { column: string; sortConfig: SortConfig }) {
  if (sortConfig.key !== column) return <span className="text-slate-600">⇕</span>
  return <span className="text-emerald-400">{sortConfig.direction === 'asc' ? '▲' : '▼'}</span>
}

export function SortButton({
  column, sortConfig, onSort, children, className = '',
}: {
  column: string; sortConfig: SortConfig; onSort: (key: string) => void; children: React.ReactNode; className?: string
}) {
  return (
    <button onClick={() => onSort(column)} className={`flex items-center gap-1 hover:text-slate-300 ${className}`}>
      {children} <SortIcon column={column} sortConfig={sortConfig} />
    </button>
  )
}
