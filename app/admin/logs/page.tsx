'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import { apiFetch, errMsg } from '@/lib/api'
import { formatDate, formatDateBR, lerFiltrosSalvos, salvarFiltros } from '@/lib/format'
import { ACOES, CATEGORIAS, labelAcao } from '@/lib/logAcoes'
import Pagination from '@/components/ui/Pagination'
import { ErrorBox, SkeletonRows } from '@/components/ui/Skeleton'

const FILTROS_STORAGE_KEY = 'logs-filtros'
const PAGE_SIZE = 50

type Periodo = 'hoje' | '7d' | '30d' | 'mes' | 'mes-anterior' | 'tudo' | 'personalizado'

const PERIODOS: { id: Periodo; label: string }[] = [
  { id: 'hoje', label: 'Hoje' },
  { id: '7d', label: '7 dias' },
  { id: '30d', label: '30 dias' },
  { id: 'mes', label: 'Este mês' },
  { id: 'mes-anterior', label: 'Mês passado' },
  { id: 'tudo', label: 'Tudo' },
  { id: 'personalizado', label: 'Personalizado' },
]

type Filtros = {
  q: string
  periodo: Periodo
  inicio: string   // usados quando periodo = 'personalizado'
  fim: string
  tipo: string     // '' | 'cat:<categoria>' | 'acao:<acao>'
  usuario: string  // id
}

const FILTROS_PADRAO: Filtros = { q: '', periodo: '30d', inicio: '', fim: '', tipo: '', usuario: '' }

function intervaloDoPeriodo(f: Filtros): { inicio: string; fim: string } {
  const hoje = new Date()
  const dias = (n: number) => { const d = new Date(hoje); d.setDate(d.getDate() - n); return formatDate(d) }
  switch (f.periodo) {
    case 'hoje': return { inicio: formatDate(hoje), fim: formatDate(hoje) }
    case '7d': return { inicio: dias(6), fim: formatDate(hoje) }
    case '30d': return { inicio: dias(29), fim: formatDate(hoje) }
    case 'mes': return { inicio: formatDate(new Date(hoje.getFullYear(), hoje.getMonth(), 1)), fim: formatDate(hoje) }
    case 'mes-anterior': return {
      inicio: formatDate(new Date(hoje.getFullYear(), hoje.getMonth() - 1, 1)),
      fim: formatDate(new Date(hoje.getFullYear(), hoje.getMonth(), 0)),
    }
    case 'tudo': return { inicio: '', fim: '' }
    case 'personalizado': return { inicio: f.inicio, fim: f.fim }
  }
}

/** Cabeçalho do grupo de dia: "Hoje", "Ontem" ou "qua., 02/12/2026" */
function rotuloDia(dataISO: string): string {
  const hoje = formatDate(new Date())
  const ontem = (() => { const d = new Date(); d.setDate(d.getDate() - 1); return formatDate(d) })()
  if (dataISO === hoje) return 'Hoje'
  if (dataISO === ontem) return 'Ontem'
  const [y, m, d] = dataISO.split('-').map(Number)
  const semana = new Date(y, m - 1, d).toLocaleDateString('pt-BR', { weekday: 'short' })
  return `${semana}, ${formatDateBR(dataISO)}`
}

/** Destaca as palavras buscadas no texto */
function Destaque({ texto, termos }: { texto: string; termos: string[] }) {
  if (!termos.length || !texto) return <>{texto}</>
  const re = new RegExp(`(${termos.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi')
  const partes = texto.split(re)
  return (
    <>
      {partes.map((p, i) => i % 2 === 1
        ? <mark key={i} className="bg-amber-400/25 text-inherit rounded px-0.5">{p}</mark>
        : <span key={i}>{p}</span>)}
    </>
  )
}

export default function LogsPage() {
  const { data: session } = useSession()
  const perfil = (session?.user as any)?.perfil

  const [filtros, setFiltros] = useState<Filtros>(() => ({ ...FILTROS_PADRAO, ...lerFiltrosSalvos(FILTROS_STORAGE_KEY).filtros }))
  const [busca, setBusca] = useState(filtros.q) // texto digitado (aplicado com atraso)
  const [pagina, setPagina] = useState(1)
  const [logs, setLogs] = useState<any[]>([])
  const [total, setTotal] = useState(0)
  const [usuarios, setUsuarios] = useState<{ id: string; nome: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [erro, setErro] = useState('')
  const [recarga, setRecarga] = useState(0)
  const buscaRef = useRef<HTMLInputElement>(null)

  const setFiltro = useCallback((patch: Partial<Filtros>) => {
    setFiltros(prev => ({ ...prev, ...patch }))
    setPagina(1)
  }, [])

  // Aplica a busca 350ms depois de parar de digitar
  useEffect(() => {
    const t = setTimeout(() => { if (busca !== filtros.q) setFiltro({ q: busca }) }, 350)
    return () => clearTimeout(t)
  }, [busca, filtros.q, setFiltro])

  useEffect(() => { salvarFiltros(FILTROS_STORAGE_KEY, { filtros }) }, [filtros])

  // Atalho: "/" foca a busca
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName)) {
        e.preventDefault()
        buscaRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const { inicio, fim } = intervaloDoPeriodo(filtros)

  useEffect(() => {
    if (perfil !== 'admin') return
    const params = new URLSearchParams({ pagina: String(pagina), pageSize: String(PAGE_SIZE) })
    if (filtros.q.trim()) params.set('q', filtros.q.trim())
    if (inicio) params.set('inicio', inicio)
    if (fim) params.set('fim', fim)
    if (filtros.tipo.startsWith('cat:')) params.set('categoria', filtros.tipo.slice(4))
    if (filtros.tipo.startsWith('acao:')) params.set('acao', filtros.tipo.slice(5))
    if (filtros.usuario) params.set('usuario', filtros.usuario)

    let cancelado = false
    setLoading(true)
    setErro('')
    apiFetch(`/api/logs?${params}`)
      .then(data => {
        if (cancelado) return
        setLogs(data.rows)
        setTotal(data.total)
        setUsuarios(data.usuarios)
      })
      .catch(e => { if (!cancelado) setErro(errMsg(e, 'Erro ao carregar os logs')) })
      .finally(() => { if (!cancelado) setLoading(false) })
    return () => { cancelado = true }
  }, [perfil, pagina, filtros.q, filtros.tipo, filtros.usuario, inicio, fim, recarga])

  if (perfil !== 'admin') {
    return (
      <div className="p-8">
        <div className="bg-red-500/10 border border-red-500/20 text-red-400 rounded-xl p-5 text-sm">
          Acesso exclusivo para administradores.
        </div>
      </div>
    )
  }

  const termos = filtros.q.trim().split(/\s+/).filter(Boolean)
  const totalPaginas = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const nomeUsuario = usuarios.find(u => u.id === filtros.usuario)?.nome ?? 'Usuário'
  const rotuloTipo = filtros.tipo.startsWith('cat:')
    ? CATEGORIAS.find(c => c.id === filtros.tipo.slice(4))?.label
    : labelAcao(filtros.tipo.slice(5))
  const rotuloPeriodo = filtros.periodo === 'personalizado'
    ? `${inicio ? formatDateBR(inicio) : '…'} até ${fim ? formatDateBR(fim) : '…'}`
    : PERIODOS.find(p => p.id === filtros.periodo)?.label

  const chips: { label: string; limpar: () => void }[] = []
  if (filtros.q) chips.push({ label: `"${filtros.q}"`, limpar: () => { setBusca(''); setFiltro({ q: '' }) } })
  if (filtros.tipo) chips.push({ label: rotuloTipo ?? filtros.tipo, limpar: () => setFiltro({ tipo: '' }) })
  if (filtros.usuario) chips.push({ label: nomeUsuario, limpar: () => setFiltro({ usuario: '' }) })
  const temFiltroAlemDoPeriodo = chips.length > 0

  const inputCls = `bg-slate-900 border border-slate-700 text-white text-sm rounded-lg px-3 py-2
                    focus:outline-none focus:ring-2 focus:ring-emerald-500/30`

  // Agrupa as linhas da página por dia
  let diaAnterior = ''

  return (
    <div className="p-8 max-w-6xl">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-white">Logs do Sistema</h1>
        <p className="text-slate-400 text-sm mt-1">Registro de todas as ações realizadas no sistema</p>
      </div>

      {/* Busca */}
      <div className="relative mb-3">
        <svg className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
        </svg>
        <input
          ref={buscaRef}
          type="text"
          value={busca}
          onChange={e => setBusca(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') setFiltro({ q: busca })
            if (e.key === 'Escape') { setBusca(''); setFiltro({ q: '' }) }
          }}
          placeholder="Buscar por número da NF, emissor, fazenda, usuário, justificativa…"
          className={`${inputCls} w-full pl-9 pr-24 py-2.5 placeholder:text-slate-500`}
        />
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-500 pointer-events-none">
          atalho <kbd className="px-1.5 py-0.5 rounded border border-slate-700 font-mono">/</kbd>
        </span>
      </div>

      {/* Filtros */}
      <div className="flex gap-2 mb-3 flex-wrap items-center">
        <div className="flex rounded-lg border border-slate-700 overflow-hidden">
          {PERIODOS.map(p => (
            <button
              key={p.id}
              onClick={() => {
                if (p.id === 'personalizado' && filtros.periodo !== 'personalizado') {
                  // começa o personalizado a partir do período que estava selecionado
                  setFiltro({ periodo: p.id, inicio, fim })
                } else {
                  setFiltro({ periodo: p.id })
                }
              }}
              className={`px-3 py-2 text-xs border-r border-slate-700 last:border-r-0 transition-all ${
                filtros.periodo === p.id
                  ? 'bg-emerald-500/10 text-emerald-400 font-medium'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {filtros.periodo === 'personalizado' && (
          <div className="flex items-center gap-1.5">
            <input type="date" value={filtros.inicio} max={filtros.fim || undefined} title="De"
              onChange={e => setFiltro({ inicio: e.target.value })} className={inputCls} />
            <span className="text-slate-500 text-xs">até</span>
            <input type="date" value={filtros.fim} min={filtros.inicio || undefined} title="Até"
              onChange={e => setFiltro({ fim: e.target.value })} className={inputCls} />
          </div>
        )}

        <select value={filtros.tipo} onChange={e => setFiltro({ tipo: e.target.value })} className={`${inputCls} max-w-64`}>
          <option value="">Todas as ações</option>
          {CATEGORIAS.map(c => (
            <optgroup key={c.id} label={c.label}>
              <option value={`cat:${c.id}`}>{c.label} — todas</option>
              {Object.entries(ACOES).filter(([, a]) => a.categoria === c.id).map(([k, a]) => (
                <option key={k} value={`acao:${k}`}>{a.label}</option>
              ))}
            </optgroup>
          ))}
        </select>

        <select value={filtros.usuario} onChange={e => setFiltro({ usuario: e.target.value })} className={`${inputCls} max-w-56`}>
          <option value="">Todos os usuários</option>
          {usuarios.map(u => <option key={u.id} value={u.id}>{u.nome}</option>)}
        </select>

        <button
          onClick={() => setRecarga(n => n + 1)}
          disabled={loading}
          title="Buscar novos registros"
          className="ml-auto px-3 py-2 text-xs rounded-lg border border-slate-700 text-slate-400
                     hover:text-white hover:border-slate-600 disabled:opacity-40 transition-all"
        >
          ↻ Atualizar
        </button>
      </div>

      {/* Filtros ativos + contagem */}
      <div className="flex gap-2 mb-4 flex-wrap items-center min-h-7">
        <span className="text-sm text-slate-400">
          {loading ? 'Buscando…' : (
            <>
              <span className="text-white font-medium">{total.toLocaleString('pt-BR')}</span> registro(s)
              <span className="text-slate-500"> · {rotuloPeriodo}</span>
            </>
          )}
        </span>
        {chips.map(c => (
          <span key={c.label} className="inline-flex items-center gap-1.5 text-xs bg-slate-800 text-slate-300 rounded-full pl-2.5 pr-1 py-0.5">
            {c.label}
            <button onClick={c.limpar} title="Remover filtro" className="w-4 h-4 rounded-full hover:bg-slate-700 hover:text-white leading-none">×</button>
          </span>
        ))}
        {temFiltroAlemDoPeriodo && (
          <button
            onClick={() => { setBusca(''); setFiltro({ q: '', tipo: '', usuario: '' }) }}
            className="text-xs text-slate-500 hover:text-slate-300 underline"
          >
            Limpar filtros
          </button>
        )}
      </div>

      {/* Tabela */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-slate-800">
              {['Hora', 'Usuário', 'Ação', 'Descrição'].map(h => (
                <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && <SkeletonRows cols={4} rows={8} />}
            {!loading && erro && (
              <tr><td colSpan={4}><ErrorBox message={erro} onRetry={() => setRecarga(n => n + 1)} /></td></tr>
            )}
            {!loading && !erro && logs.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-12 text-center">
                  <p className="text-sm text-slate-400">Nenhum registro encontrado</p>
                  <p className="text-xs text-slate-500 mt-1">
                    {temFiltroAlemDoPeriodo || filtros.periodo !== 'tudo'
                      ? 'Tente ampliar o período ou remover filtros.'
                      : 'Ainda não há ações registradas.'}
                  </p>
                </td>
              </tr>
            )}
            {!loading && !erro && logs.map((l: any) => {
              const dia = String(l.criado_em).slice(0, 10)
              const novoDia = dia !== diaAnterior
              diaAnterior = dia
              const info = ACOES[l.acao]
              return [
                novoDia && (
                  <tr key={`dia-${dia}`} className="bg-slate-950/50 border-y border-slate-800">
                    <td colSpan={4} className="px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      {rotuloDia(dia)}
                    </td>
                  </tr>
                ),
                <tr key={l.id} className="border-b border-slate-800/60 last:border-0 hover:bg-slate-800/30 transition-colors align-top">
                  <td className="px-4 py-2.5 text-xs text-slate-400 whitespace-nowrap font-mono" title={`${formatDateBR(dia)} ${String(l.criado_em).slice(11)}`}>
                    {String(l.criado_em).slice(11, 19)}
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <button
                      onClick={() => setFiltro({ usuario: l.usuario_id })}
                      title="Filtrar por este usuário"
                      className="text-sm text-slate-300 hover:text-emerald-400 hover:underline underline-offset-2"
                    >
                      <Destaque texto={l.usuario_nome} termos={termos} />
                    </button>
                  </td>
                  <td className="px-4 py-2.5">
                    <button
                      onClick={() => setFiltro({ tipo: `acao:${l.acao}` })}
                      title="Filtrar por esta ação"
                      className={`text-xs px-2 py-0.5 rounded-full font-medium whitespace-nowrap hover:ring-1 hover:ring-current ${info?.cor ?? 'bg-slate-700 text-slate-400'}`}
                    >
                      {labelAcao(l.acao)}
                    </button>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-slate-300 leading-relaxed break-words">
                    <Destaque texto={l.descricao} termos={termos} />
                  </td>
                </tr>,
              ]
            })}
          </tbody>
        </table>

        {!loading && !erro && (
          <Pagination pagina={Math.min(pagina, totalPaginas)} totalPaginas={totalPaginas} onChange={setPagina} />
        )}
      </div>
    </div>
  )
}
