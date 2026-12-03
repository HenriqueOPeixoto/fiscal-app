// Helpers de formatação e de filtros usados nas telas (client-side)

export function formatDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** 'aaaa-mm-dd...' → 'dd/mm/aaaa' */
export function formatDateBR(dateStr?: string | null): string {
  if (!dateStr) return ''
  const [y, m, d] = dateStr.slice(0, 10).split('-')
  return y && m && d ? `${d}/${m}/${y}` : dateStr
}

export function primeiroDiaMesAtual(): string {
  const d = new Date()
  return formatDate(new Date(d.getFullYear(), d.getMonth(), 1))
}

export function ultimoDiaMesAtual(): string {
  const d = new Date()
  return formatDate(new Date(d.getFullYear(), d.getMonth() + 1, 0))
}

/** 'aaaa-mm' → último dia do mês em 'aaaa-mm-dd' */
export function ultimoDiaDoMes(mes: string): string {
  const [y, m] = mes.split('-').map(Number)
  return `${mes}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`
}

/** Vencido (antes de hoje) ou próximo (até 5 dias) */
export function statusVencimento(vencimento?: string | null): 'vencido' | 'proximo' | null {
  if (!vencimento) return null
  const hoje = new Date()
  hoje.setHours(0, 0, 0, 0)
  const limite = new Date(hoje)
  limite.setDate(limite.getDate() + 5)
  const [y, m, d] = vencimento.slice(0, 10).split('-').map(Number)
  const venc = new Date(y, m - 1, d)
  if (venc < hoje) return 'vencido'
  if (venc <= limite) return 'proximo'
  return null
}

export function formatBRL(valor: unknown): string {
  return Number(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function lerFiltrosSalvos(key: string): any {
  if (typeof window === 'undefined') return {}
  try {
    const raw = sessionStorage.getItem(key)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

export function salvarFiltros(key: string, value: unknown) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value))
  } catch {}
}
