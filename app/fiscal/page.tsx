'use client'

import { useCallback, useEffect, useState } from 'react'
import { useSession } from 'next-auth/react'
import { apiFetch, errMsg, jsonBody } from '@/lib/api'
import {
  formatBRL, formatDateBR, lerFiltrosSalvos, primeiroDiaMesAtual, salvarFiltros, statusVencimento, ultimoDiaMesAtual,
} from '@/lib/format'
import { useToast } from '@/components/ui/Toast'
import Modal, { ModalCancel, ModalConfirm } from '@/components/ui/Modal'
import Pagination, { paginar } from '@/components/ui/Pagination'
import { SortButton, useSort } from '@/components/ui/Sort'
import { ErrorBox, SkeletonRows } from '@/components/ui/Skeleton'

const FILTROS_STORAGE_KEY = 'fiscal-filtros'
const PAGE_SIZE = 25

type Filtros = {
  numero: string; emissor: string; fazenda: string
  dtEmissaoInicio: string; dtEmissaoFim: string
  vencimentoInicio: string; vencimentoFim: string
}
const FILTROS_VAZIOS: Filtros = {
  numero: '', emissor: '', fazenda: '', dtEmissaoInicio: '', dtEmissaoFim: '', vencimentoInicio: '', vencimentoFim: '',
}

function getSortValue(p: any, key: string): string | number {
  switch (key) {
    case 'numero': return p.numero || ''
    case 'emissor_nome': return p.emissor_nome || ''
    case 'fazenda': return p.fazenda_nome || p.ie_tomador || ''
    case 'valor': return Number(p.valor) || 0
    case 'dt_emissao': return p.dt_emissao || ''
    case 'data_recebimento': return p.data_recebimento || ''
    case 'vencimento': return p.vencimento || ''
    case 'criado_por_nome': return p.criado_por_nome || ''
    case 'responsavel_forma_pag': return p.responsavel_forma_pag || ''
    case 'pedidos': return p.pedidos || ''
    default: return ''
  }
}

const COLUNAS: { label: string; key: string | null }[] = [
  { label: 'NF', key: 'numero' },
  { label: 'Emissor', key: 'emissor_nome' },
  { label: 'Fazenda', key: 'fazenda' },
  { label: 'Valor', key: 'valor' },
  { label: 'Data Emissão', key: 'dt_emissao' },
  { label: 'Data Rec.', key: 'data_recebimento' },
  { label: 'Observação', key: 'responsavel_forma_pag' },
  { label: 'Forma Pag.', key: null },
  { label: 'Pedidos', key: 'pedidos' },
  { label: 'Vencimento', key: 'vencimento' },
  { label: 'Protocolado por', key: 'criado_por_nome' },
  { label: 'Status', key: null },
  { label: 'Ação', key: null },
]

export default function FiscalPage() {
  const { data: session } = useSession()
  const toast = useToast()
  const [protocolos, setProtocolos] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [erroCarga, setErroCarga] = useState('')
  const [filtroStatus, setFiltroStatus] = useState<'todas' | 'pendente' | 'concluida'>(
    () => lerFiltrosSalvos(FILTROS_STORAGE_KEY).filtroStatus ?? 'pendente',
  )
  const [filtros, setFiltros] = useState<Filtros>(() => lerFiltrosSalvos(FILTROS_STORAGE_KEY).filtros ?? {
    ...FILTROS_VAZIOS, dtEmissaoInicio: primeiroDiaMesAtual(), dtEmissaoFim: ultimoDiaMesAtual(),
  })
  const [confirmarConclusao, setConfirmarConclusao] = useState<any | null>(null)
  const [concluindo, setConcluindo] = useState(false)
  const [estornando, setEstornando] = useState<string | null>(null)
  const [justificativa, setJustificativa] = useState('')
  const [enviandoEstorno, setEnviandoEstorno] = useState(false)
  const [pagina, setPagina] = useState(1)

  const perfil = (session?.user as any)?.perfil
  const userId = (session?.user as any)?.id

  const carregar = useCallback(async () => {
    setLoading(true)
    setErroCarga('')
    try {
      const params = new URLSearchParams({ status: filtroStatus })
      setProtocolos(await apiFetch(`/api/protocolo?${params}`))
    } catch (e) {
      setErroCarga(errMsg(e, 'Erro ao carregar as notas'))
    } finally {
      setLoading(false)
    }
  }, [filtroStatus])

  useEffect(() => { carregar() }, [carregar])
  useEffect(() => { salvarFiltros(FILTROS_STORAGE_KEY, { filtroStatus, filtros }) }, [filtroStatus, filtros])

  async function concluir() {
    if (!confirmarConclusao) return
    setConcluindo(true)
    try {
      await apiFetch('/api/lancamento', jsonBody('POST', { protocoloId: confirmarConclusao.id, concluida: true }))
      toast.success(`NF ${confirmarConclusao.numero} concluída`)
      setConfirmarConclusao(null)
      carregar()
    } catch (e) {
      toast.error(errMsg(e, 'Erro ao concluir a nota'))
    } finally {
      setConcluindo(false)
    }
  }

  function abrirEstorno(protocoloId: string) {
    setEstornando(protocoloId)
    setJustificativa('')
  }

  async function confirmarEstorno() {
    if (!estornando || !justificativa.trim()) return
    setEnviandoEstorno(true)
    try {
      await apiFetch(`/api/protocolo/${estornando}`, jsonBody('DELETE', { justificativa: justificativa.trim() }))
      toast.success('Nota estornada para o Compras')
      setEstornando(null)
      setJustificativa('')
      carregar()
    } catch (e) {
      toast.error(errMsg(e, 'Erro ao estornar a nota'))
    } finally {
      setEnviandoEstorno(false)
    }
  }

  const protocolosFiltrados = protocolos.filter(p => {
    if (filtros.numero && !p.numero.toLowerCase().includes(filtros.numero.toLowerCase())) return false
    if (filtros.emissor && !p.emissor_nome.toLowerCase().includes(filtros.emissor.toLowerCase())) return false
    if (filtros.fazenda) {
      const faz = (p.fazenda_nome || p.ie_tomador || '').toLowerCase()
      if (!faz.includes(filtros.fazenda.toLowerCase())) return false
    }
    const dtEmissao = p.dt_emissao?.slice(0, 10) || ''
    if (filtros.dtEmissaoInicio && dtEmissao < filtros.dtEmissaoInicio) return false
    if (filtros.dtEmissaoFim && dtEmissao > filtros.dtEmissaoFim) return false
    const vencimento = p.vencimento?.slice(0, 10) || ''
    if (filtros.vencimentoInicio && (!vencimento || vencimento < filtros.vencimentoInicio)) return false
    if (filtros.vencimentoFim && (!vencimento || vencimento > filtros.vencimentoFim)) return false
    return true
  })
  const temFiltro = Object.values(filtros).some(v => v !== '')

  const { sorted, sortConfig, handleSort } = useSort(protocolosFiltrados, getSortValue, ['pedidos'])
  const { totalPaginas, paginaAtual, itens: protocolosPaginados } = paginar(sorted, pagina, PAGE_SIZE)

  useEffect(() => {
    setPagina(1)
  }, [filtros, sortConfig.key, sortConfig.direction, filtroStatus])

  const canAct = (p: any) => {
    if (perfil === 'admin') return true
    if (perfil !== 'fiscal') return false
    return !p.responsavel_id || p.responsavel_id === userId
  }

  const inputCls = `bg-slate-900 border border-slate-700 text-white text-sm rounded-lg px-3 py-2
                    focus:outline-none focus:ring-2 focus:ring-emerald-500/30`

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold text-white">Lançamentos Fiscais</h1>
        <p className="text-slate-400 text-sm mt-1">Gerencie as notas protocoladas pelo departamento de compras</p>
      </div>

      {/* Filtros */}
      <div className="flex gap-3 mb-3 flex-wrap items-center">
        {(['todas', 'pendente', 'concluida'] as const).map(s => (
          <button
            key={s}
            onClick={() => setFiltroStatus(s)}
            className={`px-4 py-2 text-sm rounded-lg border transition-all ${
              filtroStatus === s
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 font-medium'
                : 'border-slate-700 text-slate-400 hover:text-white hover:border-slate-600'
            }`}
          >
            {{ todas: 'Todas', pendente: 'Pendentes', concluida: 'Concluídas' }[s]}
          </button>
        ))}
        <span className="ml-auto text-sm text-slate-500 flex items-center">
          {loading ? 'Carregando...' : `${protocolosFiltrados.length}${temFiltro ? ` de ${protocolos.length}` : ''} nota(s)`}
        </span>
      </div>
      <div className="flex gap-2 mb-6 flex-wrap items-end">
        {[
          { key: 'numero', placeholder: 'Nº nota', width: 'w-28' },
          { key: 'emissor', placeholder: 'Emissor', width: 'w-48' },
          { key: 'fazenda', placeholder: 'Fazenda', width: 'w-36' },
        ].map(({ key, placeholder, width }) => (
          <input
            key={key}
            type="text"
            value={filtros[key as keyof Filtros]}
            onChange={e => setFiltros(prev => ({ ...prev, [key]: e.target.value }))}
            placeholder={placeholder}
            className={`${width} ${inputCls} placeholder:text-slate-600`}
          />
        ))}
        <div className="flex flex-col gap-1">
          <label className="text-xs text-slate-500">Data de Emissão</label>
          <div className="flex items-center gap-1.5">
            <input type="date" value={filtros.dtEmissaoInicio} title="Data de Emissão (início)" className={inputCls}
              onChange={e => setFiltros(prev => ({ ...prev, dtEmissaoInicio: e.target.value }))} />
            <span className="text-slate-500 text-xs">até</span>
            <input type="date" value={filtros.dtEmissaoFim} title="Data de Emissão (fim)" className={inputCls}
              onChange={e => setFiltros(prev => ({ ...prev, dtEmissaoFim: e.target.value }))} />
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-slate-500">Vencimento</label>
          <div className="flex items-center gap-1.5">
            <input type="date" value={filtros.vencimentoInicio} title="Vencimento (início)" className={inputCls}
              onChange={e => setFiltros(prev => ({ ...prev, vencimentoInicio: e.target.value }))} />
            <span className="text-slate-500 text-xs">até</span>
            <input type="date" value={filtros.vencimentoFim} title="Vencimento (fim)" className={inputCls}
              onChange={e => setFiltros(prev => ({ ...prev, vencimentoFim: e.target.value }))} />
          </div>
        </div>
        {temFiltro && (
          <button
            onClick={() => setFiltros(FILTROS_VAZIOS)}
            className="text-xs text-slate-500 hover:text-slate-300 px-2 py-2 underline"
          >
            Limpar filtros
          </button>
        )}
      </div>

      {/* Modal de confirmação de conclusão */}
      {confirmarConclusao && (
        <Modal
          title="Concluir Nota"
          onClose={() => setConfirmarConclusao(null)}
          busy={concluindo}
          footer={<>
            <ModalCancel onClick={() => setConfirmarConclusao(null)} disabled={concluindo} />
            <ModalConfirm onClick={concluir} disabled={concluindo} autoFocus>
              {concluindo ? 'Concluindo...' : 'Confirmar Conclusão'}
            </ModalConfirm>
          </>}
        >
          <p className="text-sm text-slate-400">
            Deseja concluir a nota <span className="text-white font-medium">{confirmarConclusao.numero}</span>
            {confirmarConclusao.emissor_nome ? <> de <span className="text-white font-medium">{confirmarConclusao.emissor_nome}</span></> : null}?
          </p>
        </Modal>
      )}

      {/* Modal de estorno */}
      {estornando && (
        <Modal
          title="Estornar Nota"
          onClose={() => { setEstornando(null); setJustificativa('') }}
          busy={enviandoEstorno}
          footer={<>
            <ModalCancel onClick={() => { setEstornando(null); setJustificativa('') }} disabled={enviandoEstorno} />
            <ModalConfirm variant="danger" onClick={confirmarEstorno} disabled={!justificativa.trim() || enviandoEstorno}>
              {enviandoEstorno ? 'Estornando...' : 'Confirmar Estorno'}
            </ModalConfirm>
          </>}
        >
          <p className="text-sm text-slate-400 mb-4">
            A nota voltará para o compras. Informe o motivo da devolução.
          </p>
          <textarea
            value={justificativa}
            onChange={e => setJustificativa(e.target.value)}
            placeholder="Descreva a divergência encontrada..."
            rows={4}
            className="w-full bg-slate-800 border border-slate-700 text-white text-sm rounded-lg px-3 py-2.5
                       placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-red-500/40 resize-none"
            autoFocus
          />
        </Modal>
      )}

      {/* Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-slate-800">
              {COLUNAS.map(({ label, key }, i) => (
                <th
                  key={label}
                  className={`px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap ${
                    i === 0 ? STICKY_LEFT : i === COLUNAS.length - 1 ? STICKY_RIGHT : ''
                  }`}
                >
                  {key ? (
                    <SortButton column={key} sortConfig={sortConfig} onSort={handleSort}>{label}</SortButton>
                  ) : label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {loading && <SkeletonRows cols={COLUNAS.length} />}
            {!loading && erroCarga && (
              <tr><td colSpan={COLUNAS.length}><ErrorBox message={erroCarga} onRetry={carregar} /></td></tr>
            )}
            {!loading && !erroCarga && protocolosFiltrados.length === 0 && (
              <tr>
                <td colSpan={COLUNAS.length} className="px-4 py-10 text-center text-slate-500 text-sm">
                  {protocolos.length === 0 ? 'Nenhuma nota encontrada' : 'Nenhuma nota corresponde aos filtros'}
                </td>
              </tr>
            )}
            {!loading && protocolosPaginados.map((p: any) => {
              const venc = p.concluida ? null : statusVencimento(p.vencimento)
              return (
              <tr key={p.id} className={`group transition-colors ${
                venc === 'vencido' ? 'bg-red-500/5 hover:bg-red-500/10'
                : venc === 'proximo' ? 'bg-amber-500/5 hover:bg-amber-500/10'
                : 'hover:bg-slate-800/30'
              }`}>
                <td className={`px-4 py-3 text-sm text-white font-medium whitespace-nowrap ${STICKY_LEFT}`}>{p.numero}</td>
                <td className="px-4 py-3 text-xs text-slate-400 max-w-[200px] truncate" title={p.emissor_nome}>{p.emissor_nome}</td>
                <td className="px-4 py-3 text-xs text-slate-300 whitespace-nowrap">{p.fazenda_nome || p.ie_tomador}</td>
                <td className="px-4 py-3 text-sm text-white whitespace-nowrap">{formatBRL(p.valor)}</td>
                <td className="px-4 py-3 text-xs text-slate-400">{formatDateBR(p.dt_emissao)}</td>
                <td className="px-4 py-3 text-xs text-slate-400">{formatDateBR(p.data_recebimento)}</td>
                <td className="px-4 py-3 text-xs text-slate-300 max-w-[140px] truncate" title={p.responsavel_forma_pag}>{p.responsavel_forma_pag || '—'}</td>
                <td className="px-4 py-3 text-xs text-slate-300 whitespace-nowrap">{p.forma_pagamento || '—'}</td>
                <td className="px-4 py-3 text-xs text-slate-300">{p.pedidos || '—'}</td>
                <td className={`px-4 py-3 text-xs font-semibold ${
                  venc === 'vencido' ? 'text-red-400'
                  : venc === 'proximo' ? 'text-amber-400'
                  : 'text-slate-300 font-normal'
                }`}>{p.vencimento ? formatDateBR(p.vencimento) : '—'}</td>
                <td className="px-4 py-3 text-xs text-slate-300 whitespace-nowrap">{p.criado_por_nome || '—'}</td>
                <td className="px-4 py-3">
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium whitespace-nowrap ${
                    p.concluida
                      ? 'bg-emerald-500/10 text-emerald-400'
                      : 'bg-amber-500/10 text-amber-400'
                  }`}>
                    {p.concluida ? `✓ ${p.responsavel_nome || ''}` : 'Pendente'}
                  </span>
                </td>
                <td className={`px-4 py-3 whitespace-nowrap ${STICKY_RIGHT}`}>
                  {canAct(p) ? (
                    <div className="flex gap-1">
                      {!p.concluida && (
                        <button
                          onClick={() => setConfirmarConclusao(p)}
                          className="text-xs text-emerald-400 hover:text-emerald-300 border border-emerald-900/50
                                     hover:border-emerald-700 px-2.5 py-1 rounded transition-all"
                        >
                          Concluir
                        </button>
                      )}
                      <button
                        onClick={() => abrirEstorno(p.id)}
                        className="text-xs text-red-400 hover:text-red-300 border border-red-900/50
                                   hover:border-red-700 px-2.5 py-1 rounded transition-all"
                      >
                        Estornar
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-600">—</span>
                  )}
                </td>
              </tr>
              )
            })}
          </tbody>
        </table>
        </div>

        {!loading && <Pagination pagina={paginaAtual} totalPaginas={totalPaginas} onChange={setPagina} />}
      </div>
    </div>
  )
}

// Colunas fixas na rolagem horizontal. O fundo opaco evita que o conteúdo rolado apareça por baixo.
const STICKY_LEFT = 'sticky left-0 z-10 bg-slate-900 shadow-[1px_0_0_0_var(--color-slate-800)]'
const STICKY_RIGHT = 'sticky right-0 z-10 bg-slate-900 shadow-[-1px_0_0_0_var(--color-slate-800)]'
