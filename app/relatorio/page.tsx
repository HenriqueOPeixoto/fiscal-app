'use client'

import { useCallback, useEffect, useState } from 'react'
import { apiFetch, errMsg } from '@/lib/api'
import {
  formatBRL, formatDateBR, lerFiltrosSalvos, primeiroDiaMesAtual, salvarFiltros, statusVencimento, ultimoDiaMesAtual,
} from '@/lib/format'
import Modal, { ModalCancel } from '@/components/ui/Modal'
import Pagination, { paginar } from '@/components/ui/Pagination'
import { SortButton, useSort } from '@/components/ui/Sort'
import { ErrorBox, SkeletonRows } from '@/components/ui/Skeleton'

const FILTROS_STORAGE_KEY = 'relatorio-filtros'
const PAGE_SIZE = 25

type Filtros = {
  numero: string; emissor: string; fazenda: string; pedido: string
  dtEmissaoInicio: string; dtEmissaoFim: string
  vencimentoInicio: string; vencimentoFim: string
}
const FILTROS_VAZIOS: Filtros = {
  numero: '', emissor: '', fazenda: '', pedido: '',
  dtEmissaoInicio: '', dtEmissaoFim: '', vencimentoInicio: '', vencimentoFim: '',
}

function getStatus(n: any) {
  if (!n.protocolo_id) {
    if (n.estorno_justificativa) return { label: 'Estornada', cor: 'bg-red-500/10 text-red-400' }
    return { label: 'Pendente de Protocolo', cor: 'bg-amber-500/10 text-amber-400' }
  }
  if (!n.concluida) return { label: 'Pendente de Lançamento', cor: 'bg-blue-500/10 text-blue-400' }
  return { label: 'Concluída', cor: 'bg-emerald-500/10 text-emerald-400' }
}

function getSortValue(n: any, key: string): string | number {
  switch (key) {
    case 'numero': return n.numero || ''
    case 'emissor_nome': return n.emissor_nome || ''
    case 'fazenda': return n.fazenda_nome || n.ie_tomador || ''
    case 'valor': return Number(n.valor) || 0
    case 'dt_emissao': return n.dt_emissao || ''
    case 'forma_pagamento': return n.forma_pagamento || ''
    case 'pedidos': return n.pedidos || ''
    case 'vencimento': return n.vencimento || ''
    case 'status': return getStatus(n).label
    case 'criado_por_nome': return n.criado_por_nome || ''
    case 'data_recebimento': return n.data_recebimento || ''
    case 'concluida_em': return n.concluida_em || ''
    default: return ''
  }
}

const COLUNAS: { label: string; key: string | null }[] = [
  { label: 'NF', key: 'numero' },
  { label: 'Emissor', key: 'emissor_nome' },
  { label: 'Fazenda', key: 'fazenda' },
  { label: 'Valor', key: 'valor' },
  { label: 'Emissão', key: 'dt_emissao' },
  { label: 'Status', key: 'status' },
  { label: 'Data Protocolo', key: 'data_recebimento' },
  { label: 'Forma Pag.', key: 'forma_pagamento' },
  { label: 'Pedido', key: 'pedidos' },
  { label: 'Vencimento', key: 'vencimento' },
  { label: 'Protocolado por', key: 'criado_por_nome' },
  { label: 'Responsável Lanç.', key: null },
  { label: 'Concluída em', key: 'concluida_em' },
  { label: '', key: null },
]

export default function RelatorioPage() {
  const [notas, setNotas] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [erroCarga, setErroCarga] = useState('')
  const [filtros, setFiltros] = useState<Filtros>(() => lerFiltrosSalvos(FILTROS_STORAGE_KEY).filtros ?? {
    ...FILTROS_VAZIOS, dtEmissaoInicio: primeiroDiaMesAtual(), dtEmissaoFim: ultimoDiaMesAtual(),
  })
  const [somenteEstornadas, setSomenteEstornadas] = useState<boolean>(() => !!lerFiltrosSalvos(FILTROS_STORAGE_KEY).somenteEstornadas)
  const [pagina, setPagina] = useState(1)
  const [verJustificativa, setVerJustificativa] = useState<any>(null)
  const [verPdf, setVerPdf] = useState<{ nota: any; url?: string; erro?: string; carregando: boolean } | null>(null)

  const carregar = useCallback(async () => {
    setLoading(true)
    setErroCarga('')
    try {
      setNotas(await apiFetch('/api/relatorio'))
    } catch (e) {
      setErroCarga(errMsg(e, 'Erro ao carregar o relatório'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { carregar() }, [carregar])
  useEffect(() => { salvarFiltros(FILTROS_STORAGE_KEY, { filtros, somenteEstornadas }) }, [filtros, somenteEstornadas])

  async function abrirPdf(nota: any) {
    setVerPdf({ nota, carregando: true })
    try {
      const r = await fetch(`/api/notas/${nota.id}/pdf`)
      if (!r.ok) {
        const data = await r.json().catch(() => ({}))
        setVerPdf(prev => prev?.nota.id === nota.id ? { nota, carregando: false, erro: data.error || 'Erro ao carregar o PDF' } : prev)
        return
      }
      const url = URL.createObjectURL(await r.blob())
      setVerPdf(prev => {
        // modal fechado (ou outra nota aberta) enquanto o PDF carregava — descarta o arquivo
        if (prev?.nota.id !== nota.id) { URL.revokeObjectURL(url); return prev }
        return { nota, carregando: false, url }
      })
    } catch {
      setVerPdf(prev => prev?.nota.id === nota.id ? { nota, carregando: false, erro: 'Erro ao carregar o PDF' } : prev)
    }
  }

  const fecharPdf = useCallback(() => {
    setVerPdf(prev => {
      if (prev?.url) URL.revokeObjectURL(prev.url)
      return null
    })
  }, [])

  const notasFiltradas = notas.filter(n => {
    if (filtros.numero && !n.numero.toLowerCase().includes(filtros.numero.toLowerCase())) return false
    if (filtros.emissor && !n.emissor_nome.toLowerCase().includes(filtros.emissor.toLowerCase())) return false
    if (filtros.fazenda) {
      const faz = (n.fazenda_nome || n.ie_tomador || '').toLowerCase()
      if (!faz.includes(filtros.fazenda.toLowerCase())) return false
    }
    if (filtros.pedido && !(n.pedidos || '').toLowerCase().includes(filtros.pedido.toLowerCase())) return false
    const dtEmissao = n.dt_emissao?.slice(0, 10) || ''
    if (filtros.dtEmissaoInicio && dtEmissao < filtros.dtEmissaoInicio) return false
    if (filtros.dtEmissaoFim && dtEmissao > filtros.dtEmissaoFim) return false
    const vencimento = n.vencimento?.slice(0, 10) || ''
    if (filtros.vencimentoInicio && (!vencimento || vencimento < filtros.vencimentoInicio)) return false
    if (filtros.vencimentoFim && (!vencimento || vencimento > filtros.vencimentoFim)) return false
    if (somenteEstornadas && !n.estorno_justificativa) return false
    return true
  })
  const temFiltro = somenteEstornadas || Object.values(filtros).some(v => v !== '')

  const { sorted, sortConfig, handleSort } = useSort(notasFiltradas, getSortValue)
  const { totalPaginas, paginaAtual, itens: notasPaginadas } = paginar(sorted, pagina, PAGE_SIZE)

  useEffect(() => {
    setPagina(1)
  }, [filtros, somenteEstornadas, sortConfig.key, sortConfig.direction])

  const inputCls = `bg-slate-900 border border-slate-700 text-white text-sm rounded-lg px-3 py-2
                    focus:outline-none focus:ring-2 focus:ring-emerald-500/30`

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold text-white">Relatório</h1>
        <p className="text-slate-400 text-sm mt-1">Status de cada nota no sistema — protocolo e lançamento fiscal</p>
      </div>

      {/* Filtros */}
      <div className="flex gap-2 mb-4 flex-wrap items-end">
        {[
          { key: 'numero', placeholder: 'Nº nota', width: 'w-28' },
          { key: 'emissor', placeholder: 'Emissor', width: 'w-48' },
          { key: 'fazenda', placeholder: 'Fazenda', width: 'w-36' },
          { key: 'pedido', placeholder: 'Pedido', width: 'w-32' },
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
        <button
          onClick={() => setSomenteEstornadas(prev => !prev)}
          className={`px-3 py-2 text-sm rounded-lg border transition-all ${
            somenteEstornadas
              ? 'bg-red-500/10 border-red-500/30 text-red-400 font-medium'
              : 'border-slate-700 text-slate-400 hover:text-white hover:border-slate-600'
          }`}
        >
          Somente estornadas
        </button>
        {temFiltro && (
          <button
            onClick={() => { setFiltros(FILTROS_VAZIOS); setSomenteEstornadas(false) }}
            className="text-xs text-slate-500 hover:text-slate-300 px-2 py-2 underline"
          >
            Limpar filtros
          </button>
        )}
        <span className="text-sm text-slate-500 ml-auto py-2">
          {loading ? 'Carregando...' : `${notasFiltradas.length} de ${notas.length} nota(s)`}
        </span>
      </div>

      {/* Tabela */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-slate-800">
              {COLUNAS.map(({ label, key }, i) => (
                <th key={label || i} className={`px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide whitespace-nowrap ${
                  i === 0 ? STICKY_LEFT : ''
                }`}>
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
            {!loading && !erroCarga && notasFiltradas.length === 0 && (
              <tr>
                <td colSpan={COLUNAS.length} className="px-4 py-10 text-center text-slate-500 text-sm">
                  {notas.length === 0 ? 'Nenhuma nota encontrada' : 'Nenhuma nota corresponde aos filtros'}
                </td>
              </tr>
            )}
            {!loading && notasPaginadas.map((n: any) => {
              const status = getStatus(n)
              const venc = n.concluida ? null : statusVencimento(n.vencimento)
              return (
                <tr key={n.id} className={`transition-colors ${
                  venc === 'vencido' ? 'bg-red-500/5 hover:bg-red-500/10'
                  : venc === 'proximo' ? 'bg-amber-500/5 hover:bg-amber-500/10'
                  : 'hover:bg-slate-800/30'
                }`}>
                  <td className={`px-4 py-3 text-sm text-white font-medium whitespace-nowrap ${STICKY_LEFT}`}>
                    <button
                      onClick={() => abrirPdf(n)}
                      title="Ver PDF da nota"
                      className="hover:text-emerald-400 hover:underline underline-offset-2 cursor-pointer"
                    >
                      {n.numero}
                    </button>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-400 max-w-[200px] truncate" title={n.emissor_nome}>{n.emissor_nome}</td>
                  <td className="px-4 py-3 text-xs text-slate-300 whitespace-nowrap">{n.fazenda_nome || n.ie_tomador || '—'}</td>
                  <td className="px-4 py-3 text-sm text-white whitespace-nowrap">{formatBRL(n.valor)}</td>
                  <td className="px-4 py-3 text-xs text-slate-400">{formatDateBR(n.dt_emissao)}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium whitespace-nowrap ${status.cor}`}>
                      {status.label}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-400">{formatDateBR(n.data_recebimento) || '—'}</td>
                  <td className="px-4 py-3 text-xs text-slate-300 whitespace-nowrap">{n.forma_pagamento || '—'}</td>
                  <td className="px-4 py-3 text-xs text-slate-300">{n.pedidos || '—'}</td>
                  <td className={`px-4 py-3 text-xs font-semibold ${
                    venc === 'vencido' ? 'text-red-400'
                    : venc === 'proximo' ? 'text-amber-400'
                    : 'text-slate-300 font-normal'
                  }`}>{n.vencimento ? formatDateBR(n.vencimento) : '—'}</td>
                  <td className="px-4 py-3 text-xs text-slate-300 whitespace-nowrap">{n.criado_por_nome || '—'}</td>
                  <td className="px-4 py-3 text-xs text-slate-300 whitespace-nowrap">{n.responsavel_nome || '—'}</td>
                  <td className="px-4 py-3 text-xs text-slate-400">{formatDateBR(n.concluida_em) || '—'}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {status.label === 'Estornada' && (
                      <button
                        onClick={() => setVerJustificativa(n)}
                        className="text-xs text-red-400 hover:text-red-300 border border-red-900/50
                                   hover:border-red-700 px-2.5 py-1 rounded transition-all whitespace-nowrap"
                      >
                        Ver justificativa
                      </button>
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

      {/* Modal: PDF da nota */}
      {verPdf && (
        <Modal onClose={fecharPdf} size={verPdf.url ? 'max-w-5xl h-[90vh]' : 'max-w-md'}>
          <div className="flex items-start justify-between gap-4 mb-4">
            <p className="text-slate-400 text-sm">
              NF <span className="text-white font-medium">{verPdf.nota.numero}</span> — {verPdf.nota.emissor_nome}
            </p>
            <ModalCancel onClick={fecharPdf}>Fechar</ModalCancel>
          </div>
          {verPdf.carregando && <p className="text-sm text-slate-400 py-6 text-center">Carregando PDF...</p>}
          {verPdf.erro && <p className="text-sm text-red-400 py-6 text-center">{verPdf.erro}</p>}
          {verPdf.url && (
            <iframe src={verPdf.url} title={`PDF NF ${verPdf.nota.numero}`} className="flex-1 w-full rounded-lg bg-[#fff]" />
          )}
        </Modal>
      )}

      {/* Modal: justificativa do estorno */}
      {verJustificativa && (
        <Modal
          title="Justificativa do estorno"
          onClose={() => setVerJustificativa(null)}
          footer={<ModalCancel onClick={() => setVerJustificativa(null)}>Fechar</ModalCancel>}
        >
          <p className="text-slate-400 text-sm mb-4">
            NF <span className="text-white font-medium">{verJustificativa.numero}</span> —{' '}
            {verJustificativa.emissor_nome}
          </p>
          <div className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 mb-4">
            <p className="text-sm text-slate-300 whitespace-pre-wrap">{verJustificativa.estorno_justificativa}</p>
          </div>
          <p className="text-xs text-slate-500">
            Estornada por <span className="text-slate-300">{verJustificativa.estornada_por}</span> em{' '}
            {formatDateBR(verJustificativa.estorno_em)}
          </p>
        </Modal>
      )}
    </div>
  )
}

const STICKY_LEFT = 'sticky left-0 z-10 bg-slate-900 shadow-[1px_0_0_0_var(--color-slate-800)]'
