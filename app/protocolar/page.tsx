'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import { apiFetch, errMsg, jsonBody } from '@/lib/api'
import {
  formatBRL, formatDate, formatDateBR, lerFiltrosSalvos, primeiroDiaMesAtual, salvarFiltros, ultimoDiaMesAtual,
} from '@/lib/format'
import { useToast } from '@/components/ui/Toast'
import Modal, { ModalCancel, ModalConfirm } from '@/components/ui/Modal'
import Pagination, { paginar } from '@/components/ui/Pagination'
import { SortButton, useSort } from '@/components/ui/Sort'
import { ErrorBox, SkeletonList } from '@/components/ui/Skeleton'

type ExtraFields = {
  responsavel: string
  formaPagamento: string
  pedidos: string
  vencimento: string
}

type Filtros = {
  numero: string; emissor: string; fazenda: string; responsavel: string
  dtEmissaoInicio: string; dtEmissaoFim: string
}

const FILTROS_VAZIOS: Filtros = { numero: '', emissor: '', fazenda: '', responsavel: '', dtEmissaoInicio: '', dtEmissaoFim: '' }
const FILTROS_STORAGE_KEY = 'protocolar-filtros'
const PAGE_SIZE = 25

const FORMAS_PAGAMENTO = [
  'BOLETO', 'PIX', 'TRANSFERÊNCIA', 'REMESSA ENTREGA FUTURA', 'PAGA', 'GARANTIA', 'DEVOLUÇÃO', 'OUTRAS SAÍDAS', 'FECHAMENTO',
]

// Mesma grade para cabeçalho e linhas: checkbox | número | emissor | fazenda | valor | emissão | menu
const GRID = 'grid grid-cols-[1rem_6.5rem_minmax(0,1fr)_9rem_8rem_5.5rem_1.75rem] gap-x-4 items-center'

const emptyExtra = (): ExtraFields => ({ responsavel: '', formaPagamento: '', pedidos: '', vencimento: '' })

function extraFromNota(nota: any): ExtraFields {
  return {
    responsavel: nota.responsavel_pagamento || '',
    formaPagamento: nota.forma_pagamento || '',
    pedidos: nota.pedidos || '',
    vencimento: nota.vencimento || '',
  }
}

function getSortValue(nota: any, key: string): string | number {
  switch (key) {
    case 'numero': return nota.numero || ''
    case 'emissor_nome': return nota.emissor_nome || ''
    case 'fazenda': return nota.fazenda_nome || nota.ie_tomador || ''
    case 'valor': return Number(nota.valor) || 0
    case 'dt_emissao': return nota.dt_emissao || ''
    default: return ''
  }
}

type RowState = 'saving' | 'saved' | 'erro'

export default function ProtocolarPage() {
  const { data: session } = useSession()
  const toast = useToast()
  const perfil = (session?.user as any)?.perfil

  const [notas, setNotas] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [erroCarga, setErroCarga] = useState('')
  const [selecionadas, setSelecionadas] = useState<Set<string>>(new Set())
  const [dataRecebimento, setDataRecebimento] = useState('')
  const [extraFields, setExtraFields] = useState<Record<string, ExtraFields>>({})
  const [ieDraft, setIeDraft] = useState<Record<string, string>>({})
  const [rowState, setRowState] = useState<Record<string, RowState>>({})
  const [fazendas, setFazendas] = useState<{ id: string; nome: string; ie_tomador: string }[]>([])
  const [salvando, setSalvando] = useState(false)
  const [tentouProtocolar, setTentouProtocolar] = useState(false)
  const [filtros, setFiltros] = useState<Filtros>(() => lerFiltrosSalvos(FILTROS_STORAGE_KEY).filtros ?? {
    ...FILTROS_VAZIOS, dtEmissaoInicio: primeiroDiaMesAtual(), dtEmissaoFim: ultimoDiaMesAtual(),
  })
  const [somenteEstornadas, setSomenteEstornadas] = useState<boolean>(() => !!lerFiltrosSalvos(FILTROS_STORAGE_KEY).somenteEstornadas)
  const [cancelandoNota, setCancelandoNota] = useState<{ id: string; numero: string } | null>(null)
  const [cancelarStatus, setCancelarStatus] = useState('Cancelamento de NF-e homologado')
  const [cancelarLoading, setCancelarLoading] = useState(false)
  const [confirmandoExclusao, setConfirmandoExclusao] = useState(false)
  const [excluindo, setExcluindo] = useState(false)
  const [pagina, setPagina] = useState(1)
  const [gerandoPdf, setGerandoPdf] = useState(false)
  const [menuAberto, setMenuAberto] = useState<string | null>(null)
  const [lote, setLote] = useState({ formaPagamento: '', ie: '', vencimento: '' })
  const [aplicandoLote, setAplicandoLote] = useState(false)
  const savedTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({})

  const carregarNotas = useCallback(async () => {
    setErroCarga('')
    try {
      const data: any[] = await apiFetch('/api/notas?semProtocolo=true')
      setNotas(data)
      // Preenche com os valores salvos, mantendo edições locais ainda não salvas
      setExtraFields(prev => {
        const next = { ...prev }
        for (const nota of data) {
          if (!prev[nota.id]) next[nota.id] = extraFromNota(nota)
        }
        return next
      })
    } catch (e) {
      setErroCarga(errMsg(e, 'Erro ao carregar as notas'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (perfil === 'fiscal') return
    carregarNotas()
    apiFetch<{ hoje: string }>('/api/data-servidor').then(d => setDataRecebimento(d.hoje)).catch(() => {})
    apiFetch('/api/fazendas').then(setFazendas).catch(e => toast.error(errMsg(e, 'Erro ao carregar as fazendas')))
  }, [perfil, carregarNotas, toast])

  useEffect(() => {
    salvarFiltros(FILTROS_STORAGE_KEY, { filtros, somenteEstornadas })
  }, [filtros, somenteEstornadas])

  // Fecha o menu "⋯" ao clicar fora
  useEffect(() => {
    if (!menuAberto) return
    // O React (App Router) escuta eventos no próprio document, então stopPropagation
    // no onMouseDown não impede este listener — por isso verificamos o alvo.
    const fechar = (e: MouseEvent) => {
      if ((e.target as Element | null)?.closest?.('[data-menu-acoes]')) return
      setMenuAberto(null)
    }
    document.addEventListener('mousedown', fechar)
    return () => document.removeEventListener('mousedown', fechar)
  }, [menuAberto])

  useEffect(() => {
    const timers = savedTimers.current
    return () => { Object.values(timers).forEach(clearTimeout) }
  }, [])

  const notasFiltradas = notas.filter(n => {
    if (filtros.numero && !n.numero.toLowerCase().includes(filtros.numero.toLowerCase())) return false
    if (filtros.emissor && !n.emissor_nome.toLowerCase().includes(filtros.emissor.toLowerCase())) return false
    if (filtros.fazenda) {
      const faz = (n.fazenda_nome || n.ie_tomador || '').toLowerCase()
      if (!faz.includes(filtros.fazenda.toLowerCase())) return false
    }
    if (filtros.responsavel && !(n.responsavel_pagamento || '').toLowerCase().includes(filtros.responsavel.toLowerCase())) return false
    const dtEmissao = n.dt_emissao?.slice(0, 10) || ''
    if (filtros.dtEmissaoInicio && dtEmissao < filtros.dtEmissaoInicio) return false
    if (filtros.dtEmissaoFim && dtEmissao > filtros.dtEmissaoFim) return false
    if (somenteEstornadas && !n.estorno_justificativa) return false
    return true
  })
  const temFiltro = somenteEstornadas || Object.values(filtros).some(v => v !== '')

  const { sorted: notasOrdenadas, sortConfig, handleSort } = useSort(notasFiltradas, getSortValue)
  const { totalPaginas, paginaAtual, itens: notasPaginadas } = paginar(notasOrdenadas, pagina, PAGE_SIZE)

  useEffect(() => {
    setPagina(1)
  }, [filtros, somenteEstornadas, sortConfig.key, sortConfig.direction])

  // ---- Hooks acima; a partir daqui pode haver retorno antecipado ----

  if (perfil === 'fiscal') {
    return (
      <div className="p-8">
        <div className="bg-red-500/10 border border-red-500/20 text-red-400 rounded-xl p-5 text-sm">
          Acesso restrito ao departamento de Compras.
        </div>
      </div>
    )
  }

  function getExtra(notaId: string): ExtraFields {
    return extraFields[notaId] ?? emptyExtra()
  }

  function setExtra(notaId: string, patch: Partial<ExtraFields>) {
    setExtraFields(prev => ({ ...prev, [notaId]: { ...(prev[notaId] ?? emptyExtra()), ...patch } }))
  }

  function getIeDraft(nota: any): string {
    return ieDraft[nota.id] ?? (nota.ie_tomador || '')
  }

  function getRowChanged(nota: any): boolean {
    const extra = getExtra(nota.id)
    return (
      extra.responsavel !== (nota.responsavel_pagamento ?? '') ||
      extra.formaPagamento !== (nota.forma_pagamento ?? '') ||
      extra.pedidos !== (nota.pedidos ?? '') ||
      extra.vencimento !== (nota.vencimento ?? '') ||
      getIeDraft(nota) !== (nota.ie_tomador ?? '')
    )
  }

  function marcarRow(notaId: string, state: RowState | null) {
    clearTimeout(savedTimers.current[notaId])
    setRowState(prev => {
      const next = { ...prev }
      if (state) next[notaId] = state
      else delete next[notaId]
      return next
    })
    if (state === 'saved') {
      savedTimers.current[notaId] = setTimeout(() => marcarRow(notaId, null), 2000)
    }
  }

  /**
   * Salva os campos da nota. `override` carrega valores que acabaram de mudar e ainda
   * não chegaram ao estado (o setState é assíncrono). Retorna true se salvou.
   */
  async function salvarNota(notaId: string, override?: { extra?: Partial<ExtraFields>; ie?: string }): Promise<boolean> {
    const nota = notas.find(n => n.id === notaId)
    if (!nota) return false
    const extra = { ...getExtra(notaId), ...override?.extra }
    const ie = override?.ie ?? getIeDraft(nota)
    marcarRow(notaId, 'saving')
    try {
      await apiFetch(`/api/notas/${notaId}`, jsonBody('PATCH', {
        responsavelPagamento: extra.responsavel,
        ieTomador: ie,
        formaPagamento: extra.formaPagamento,
        pedidos: extra.pedidos,
        vencimento: extra.vencimento,
      }))
      // Atualiza a nota localmente (sem recarregar a lista inteira)
      const fazendaNome = fazendas.find(f => f.ie_tomador === ie)?.nome
      setNotas(prev => prev.map(n => n.id !== notaId ? n : {
        ...n,
        responsavel_pagamento: extra.responsavel.trim() || null,
        forma_pagamento: extra.formaPagamento || null,
        pedidos: extra.pedidos.trim() || null,
        vencimento: extra.vencimento || null,
        ie_tomador: ie || null,
        fazenda_nome: fazendaNome ?? (ie ? n.fazenda_nome : null),
      }))
      setExtra(notaId, {
        responsavel: extra.responsavel.trim(),
        pedidos: extra.pedidos.trim(),
      })
      setIeDraft(prev => { const n = { ...prev }; delete n[notaId]; return n })
      marcarRow(notaId, 'saved')
      return true
    } catch {
      marcarRow(notaId, 'erro')
      return false
    }
  }

  function toggleAll() {
    const ids = notasFiltradas.map(n => n.id)
    const allChecked = ids.every(id => selecionadas.has(id))
    const next = new Set(selecionadas)
    if (allChecked) ids.forEach(id => next.delete(id))
    else ids.forEach(id => next.add(id))
    setSelecionadas(next)
  }

  const selecionadasSemForma = Array.from(selecionadas).filter(id => !getExtra(id).formaPagamento.trim())
  const selecionadasSemIE = Array.from(selecionadas).filter(id => !notas.find(n => n.id === id)?.ie_tomador)
  const podeProtocolar = selecionadas.size > 0 && selecionadasSemForma.length === 0 && selecionadasSemIE.length === 0
  const loteVazio = !lote.formaPagamento && !lote.ie && !lote.vencimento

  async function aplicarLote() {
    if (loteVazio || !selecionadas.size) return
    setAplicandoLote(true)
    const patch: Partial<ExtraFields> = {}
    if (lote.formaPagamento) patch.formaPagamento = lote.formaPagamento
    if (lote.vencimento) patch.vencimento = lote.vencimento

    const ids = Array.from(selecionadas)
    for (const id of ids) {
      setExtra(id, patch)
      if (lote.ie) setIeDraft(prev => ({ ...prev, [id]: lote.ie }))
    }
    const resultados = await Promise.all(ids.map(id => salvarNota(id, { extra: patch, ie: lote.ie || undefined })))
    const ok = resultados.filter(Boolean).length
    const erros = resultados.length - ok
    if (erros) toast.error(`${ok} nota(s) atualizada(s), ${erros} com erro`)
    else toast.success(`${ok} nota(s) atualizada(s)`)
    setLote({ formaPagamento: '', ie: '', vencimento: '' })
    setAplicandoLote(false)
  }

  async function confirmarCancelar() {
    if (!cancelandoNota) return
    setCancelarLoading(true)
    try {
      await apiFetch(`/api/notas/${cancelandoNota.id}/cancelar`, jsonBody('POST', { status: cancelarStatus }))
      toast.success(`NF ${cancelandoNota.numero} movida para Canceladas`)
      setSelecionadas(prev => { const n = new Set(prev); n.delete(cancelandoNota.id); return n })
      setCancelandoNota(null)
      await carregarNotas()
    } catch (e) {
      toast.error(errMsg(e, 'Erro ao cancelar a nota'))
    } finally {
      setCancelarLoading(false)
    }
  }

  async function handleProtocolar() {
    setTentouProtocolar(true)
    if (!podeProtocolar) return
    setSalvando(true)

    let ok = 0
    const falhas: string[] = []
    for (const notaId of selecionadas) {
      const extra = getExtra(notaId)
      try {
        await apiFetch('/api/protocolo', jsonBody('POST', {
          notaId,
          responsavelFormaPag: extra.responsavel || null,
          formaPagamento: extra.formaPagamento,
          pedidos: extra.pedidos || null,
          vencimento: extra.vencimento || null,
        }))
        ok++
      } catch (e) {
        const numero = notas.find(n => n.id === notaId)?.numero ?? notaId
        falhas.push(`NF ${numero}: ${errMsg(e)}`)
      }
    }

    if (ok) toast.success(`${ok} nota(s) protocolada(s)`)
    if (falhas.length) toast.error(`${falhas.length} com erro — ${falhas.slice(0, 3).join('; ')}${falhas.length > 3 ? '…' : ''}`)
    setSelecionadas(new Set())
    setExtraFields({})
    setTentouProtocolar(false)
    await carregarNotas()
    setSalvando(false)
  }

  async function handleExcluir() {
    setExcluindo(true)
    let ok = 0, erros = 0
    for (const notaId of selecionadas) {
      try {
        await apiFetch(`/api/notas/${notaId}`, { method: 'DELETE' })
        ok++
      } catch {
        erros++
      }
    }
    if (ok) toast.success(`${ok} nota(s) excluída(s)`)
    if (erros) toast.error(`${erros} nota(s) não puderam ser excluídas`)
    setSelecionadas(new Set())
    setExtraFields({})
    setConfirmandoExclusao(false)
    await carregarNotas()
    setExcluindo(false)
  }

  async function gerarPdf() {
    setGerandoPdf(true)
    // Abre a aba em branco já no clique (síncrono) — se esperarmos os imports dinâmicos
    // resolverem antes de chamar window.open, o navegador não associa mais ao gesto do
    // usuário e bloqueia como pop-up
    const novaJanela = window.open('', '_blank')
    try {
      const { jsPDF } = await import('jspdf')
      const { autoTable } = await import('jspdf-autotable')

      const doc = new jsPDF({ orientation: 'landscape' })
      doc.setFontSize(14)
      doc.text('Notas Pendentes de Protocolo', 14, 15)
      doc.setFontSize(9)
      doc.setTextColor(100)
      doc.text(`Emitido em ${formatDateBR(formatDate(new Date()))} — ${notasOrdenadas.length} nota(s)`, 14, 21)

      autoTable(doc, {
        startY: 26,
        head: [['Número', 'Emissor', 'Fazenda', 'Valor', 'Emissão', 'Observação', 'Pedidos', 'Forma Pag.', 'Vencimento']],
        body: notasOrdenadas.map((n: any) => [
          n.numero,
          n.emissor_nome,
          n.fazenda_nome || n.ie_tomador || '—',
          formatBRL(n.valor),
          formatDateBR(n.dt_emissao),
          n.responsavel_pagamento || '—',
          n.pedidos || '—',
          n.forma_pagamento || '—',
          n.vencimento ? formatDateBR(n.vencimento) : '—',
        ]),
        styles: { fontSize: 8 },
        columnStyles: { 1: { cellWidth: 50 } },
        headStyles: { fillColor: [16, 185, 129] },
      })

      const blobUrl = doc.output('bloburl') as unknown as string
      if (novaJanela) {
        novaJanela.location.href = blobUrl
      } else {
        // pop-up bloqueado pelo navegador — cai para o download direto
        doc.save(`notas-protocolar-${formatDate(new Date())}.pdf`)
      }
    } catch (e) {
      console.error('Erro ao gerar PDF:', e)
      novaJanela?.close()
      toast.error('Erro ao gerar o PDF')
    } finally {
      setGerandoPdf(false)
    }
  }

  const inputFiltro = `bg-slate-900 border border-slate-700 text-white text-sm rounded-lg px-3 py-2
                       placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/30`
  const inputRow = `bg-slate-800 border border-slate-700 text-white text-xs rounded-lg px-2.5 py-1.5
                    placeholder:text-slate-600 focus:outline-none focus:ring-1 focus:ring-emerald-500/50`
  const todasSelecionadas = notasFiltradas.length > 0 && notasFiltradas.every(n => selecionadas.has(n.id))

  return (
    <div className="p-8 max-w-6xl">
      <div className="mb-6">
        <h1 className="text-2xl font-semibold text-white">Protocolar Notas</h1>
        <p className="text-slate-400 text-sm mt-1">
          Preencha e salve os dados de cada nota, selecione as recebidas e protocole para o fiscal
        </p>
      </div>

      {/* Barra de ações (fixa) */}
      <div className="sticky top-0 z-20 bg-slate-900 border border-slate-800 rounded-xl mb-6 shadow-lg shadow-black/20">
        <div className="p-4 flex gap-4 flex-wrap items-end">
          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">Data de Recebimento</label>
            <div className="bg-slate-800/50 border border-slate-800 text-slate-300 text-sm rounded-lg px-3 py-2">
              {dataRecebimento ? formatDateBR(dataRecebimento) : '—'}
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <button
              onClick={handleProtocolar}
              disabled={!selecionadas.size || salvando}
              className="bg-emerald-500 hover:brightness-110 disabled:bg-emerald-500/30 disabled:cursor-not-allowed
                         text-on-accent font-semibold rounded-lg px-5 py-2 text-sm transition-all"
            >
              {salvando ? 'Protocolando...' : `Protocolar (${selecionadas.size})`}
            </button>
          </div>
          <div className="flex flex-col gap-0.5 self-center">
            {tentouProtocolar && selecionadasSemForma.length > 0 && (
              <p className="text-xs text-red-400">{selecionadasSemForma.length} nota(s) sem Forma de Pagamento</p>
            )}
            {tentouProtocolar && selecionadasSemIE.length > 0 && (
              <p className="text-xs text-red-400">{selecionadasSemIE.length} nota(s) sem Fazenda (IE)</p>
            )}
          </div>
          <button
            onClick={() => setConfirmandoExclusao(true)}
            disabled={!selecionadas.size || salvando}
            className="ml-auto px-3 py-2 text-xs rounded-lg border border-slate-700 text-slate-400
                       hover:text-red-400 hover:border-red-500/40 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
          >
            Excluir selecionadas
          </button>
        </div>

        {/* Edição em lote */}
        {selecionadas.size > 0 && (
          <div className="px-4 py-3 border-t border-slate-800 flex gap-3 flex-wrap items-center bg-slate-950/40 rounded-b-xl">
            <span className="text-xs text-slate-400">
              Aplicar às <span className="text-white font-medium">{selecionadas.size}</span> selecionada(s):
            </span>
            <select
              value={lote.formaPagamento}
              onChange={e => setLote(prev => ({ ...prev, formaPagamento: e.target.value }))}
              className={`${inputRow} w-44`}
            >
              <option value="">Forma de pagamento…</option>
              {FORMAS_PAGAMENTO.map(f => <option key={f} value={f}>{f}</option>)}
            </select>
            <select
              value={lote.ie}
              onChange={e => setLote(prev => ({ ...prev, ie: e.target.value }))}
              className={`${inputRow} w-44`}
            >
              <option value="">Fazenda…</option>
              {fazendas.map(f => <option key={f.id} value={f.ie_tomador}>{f.nome}</option>)}
            </select>
            <input
              type="date"
              value={lote.vencimento}
              onChange={e => setLote(prev => ({ ...prev, vencimento: e.target.value }))}
              title="Vencimento"
              className={inputRow}
            />
            <button
              onClick={aplicarLote}
              disabled={loteVazio || aplicandoLote}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-emerald-500/40 text-emerald-400
                         hover:bg-emerald-500/10 disabled:opacity-30 disabled:cursor-not-allowed transition-all"
            >
              {aplicandoLote ? 'Salvando...' : 'Aplicar e salvar'}
            </button>
            <button
              onClick={() => setSelecionadas(new Set())}
              className="ml-auto text-xs text-slate-500 hover:text-slate-300 underline"
            >
              Limpar seleção
            </button>
          </div>
        )}
      </div>

      {/* Filtros */}
      <div className="flex gap-2 mb-4 flex-wrap items-end">
        {[
          { key: 'numero', placeholder: 'Nº nota', width: 'w-28' },
          { key: 'emissor', placeholder: 'Emissor', width: 'w-48' },
          { key: 'fazenda', placeholder: 'Fazenda', width: 'w-36' },
          { key: 'responsavel', placeholder: 'Observação', width: 'w-40' },
        ].map(({ key, placeholder, width }) => (
          <input
            key={key}
            type="text"
            value={filtros[key as keyof Filtros]}
            onChange={e => setFiltros(prev => ({ ...prev, [key]: e.target.value }))}
            placeholder={placeholder}
            className={`${width} ${inputFiltro}`}
          />
        ))}
        <div className="flex flex-col gap-1">
          <label className="text-xs text-slate-500">Data de Emissão</label>
          <div className="flex items-center gap-1.5">
            <input type="date" value={filtros.dtEmissaoInicio} title="Data de Emissão (início)" className={inputFiltro}
              onChange={e => setFiltros(prev => ({ ...prev, dtEmissaoInicio: e.target.value }))} />
            <span className="text-slate-500 text-xs">até</span>
            <input type="date" value={filtros.dtEmissaoFim} title="Data de Emissão (fim)" className={inputFiltro}
              onChange={e => setFiltros(prev => ({ ...prev, dtEmissaoFim: e.target.value }))} />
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
        <button
          onClick={gerarPdf}
          disabled={gerandoPdf || !notasOrdenadas.length}
          className="px-3 py-2 text-sm rounded-lg border border-slate-700 text-slate-400
                     hover:text-white hover:border-slate-600 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
        >
          {gerandoPdf ? 'Gerando PDF...' : 'Gerar PDF'}
        </button>
        {temFiltro && (
          <button
            onClick={() => { setFiltros(FILTROS_VAZIOS); setSomenteEstornadas(false) }}
            className="text-xs text-slate-500 hover:text-slate-300 px-2 py-2 underline"
          >
            Limpar filtros
          </button>
        )}
        {temFiltro && (
          <span className="text-sm text-slate-500 ml-auto py-2">
            {notasFiltradas.length} de {notas.length} nota(s)
          </span>
        )}
      </div>

      {/* Lista */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl">
        {/* Cabeçalho */}
        <div className={`${GRID} px-5 py-2.5 border-b border-slate-800 text-xs font-medium text-slate-500`}>
          <input
            type="checkbox"
            checked={todasSelecionadas}
            onChange={toggleAll}
            disabled={!notasFiltradas.length}
            title={todasSelecionadas ? 'Desmarcar todas' : `Selecionar as ${notasFiltradas.length} notas filtradas`}
            className="w-4 h-4 accent-emerald-500"
          />
          <SortButton column="numero" sortConfig={sortConfig} onSort={handleSort}>Número</SortButton>
          <SortButton column="emissor_nome" sortConfig={sortConfig} onSort={handleSort}>
            Emissor
            <span className="ml-2 font-normal text-slate-600">
              {loading ? '' : `${notasFiltradas.length} nota(s) sem protocolo`}
            </span>
          </SortButton>
          <SortButton column="fazenda" sortConfig={sortConfig} onSort={handleSort}>Fazenda</SortButton>
          <SortButton column="valor" sortConfig={sortConfig} onSort={handleSort} className="justify-end">Valor</SortButton>
          <SortButton column="dt_emissao" sortConfig={sortConfig} onSort={handleSort}>Emissão</SortButton>
          <span />
        </div>

        {loading ? (
          <SkeletonList rows={6} />
        ) : erroCarga ? (
          <ErrorBox message={erroCarga} onRetry={carregarNotas} />
        ) : notasFiltradas.length === 0 ? (
          <div className="p-10 text-center text-slate-500 text-sm">
            {notas.length === 0 ? 'Nenhuma nota pendente de protocolo' : 'Nenhuma nota corresponde aos filtros'}
          </div>
        ) : (
          <div className="divide-y divide-slate-800">
            {notasPaginadas.map((nota: any) => {
              const extra = getExtra(nota.id)
              const checked = selecionadas.has(nota.id)
              const formaInvalida = tentouProtocolar && checked && !extra.formaPagamento.trim()
              const ieInvalida = tentouProtocolar && checked && !nota.ie_tomador
              const rs = rowState[nota.id]
              const rowChanged = getRowChanged(nota)
              return (
                <div key={nota.id} className={`px-5 py-3 transition-colors ${checked ? 'bg-emerald-500/5' : 'hover:bg-slate-800/30'}`}>
                  {/* Linha 1: dados da nota */}
                  <div className={GRID}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={e => {
                        const next = new Set(selecionadas)
                        if (e.target.checked) next.add(nota.id)
                        else next.delete(nota.id)
                        setSelecionadas(next)
                        if (!e.target.checked) setTentouProtocolar(false)
                      }}
                      className="w-4 h-4 accent-emerald-500"
                    />
                    <p className="text-sm text-white font-medium truncate">{nota.numero}</p>
                    <p className="text-sm text-slate-300 truncate" title={nota.emissor_nome}>{nota.emissor_nome}</p>
                    <p className="text-sm text-slate-300 truncate">
                      {nota.fazenda_nome || nota.ie_tomador || <span className="text-amber-400 text-xs">Sem fazenda</span>}
                    </p>
                    <p className="text-sm font-semibold text-white text-right">{formatBRL(nota.valor)}</p>
                    <p className="text-xs text-slate-400">{formatDateBR(nota.dt_emissao)}</p>
                    <div className="relative" data-menu-acoes>
                      <button
                        onClick={() => setMenuAberto(prev => prev === nota.id ? null : nota.id)}
                        title="Mais ações"
                        className="w-7 h-7 flex items-center justify-center rounded-md text-slate-500 hover:text-white hover:bg-slate-800"
                      >
                        ⋯
                      </button>
                      {menuAberto === nota.id && (
                        <div
                          className="absolute right-0 top-8 z-30 w-52 bg-slate-900 border border-slate-700 rounded-lg shadow-xl py-1"
                        >
                          <button
                            onClick={() => {
                              setMenuAberto(null)
                              setCancelandoNota({ id: nota.id, numero: nota.numero })
                              setCancelarStatus('Cancelamento de NF-e homologado')
                            }}
                            className="w-full text-left px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 hover:text-red-400"
                          >
                            Marcar como cancelada
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Aviso de estorno */}
                  {nota.estorno_justificativa && (
                    <div className="mt-2 ml-8 flex items-start gap-2 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                      <span className="text-red-400 text-xs mt-0.5">⚠</span>
                      <div>
                        <p className="text-xs font-medium text-red-400">
                          Estornada por {nota.estornada_por} em {formatDateBR(nota.estorno_em)}
                        </p>
                        <p className="text-xs text-red-300/80 mt-0.5">{nota.estorno_justificativa}</p>
                      </div>
                    </div>
                  )}

                  {/* Linha 2: campos editáveis — gravados pelo botão Salvar (ou Enter nos campos de texto) */}
                  <div className="mt-2 ml-8 flex gap-3 flex-wrap items-end">
                    <div>
                      <label className={`block text-[11px] mb-0.5 ${ieInvalida ? 'text-red-400 font-medium' : !nota.ie_tomador ? 'text-amber-400' : 'text-slate-500'}`}>
                        Fazenda (IE){ieInvalida ? ' — obrigatória' : ''}
                      </label>
                      <select
                        value={getIeDraft(nota)}
                        onChange={e => setIeDraft(prev => ({ ...prev, [nota.id]: e.target.value }))}
                        className={`${inputRow} w-40 ${ieInvalida ? '!border-red-500/50 !bg-red-500/10' : ''}`}
                      >
                        <option value="">Selecionar...</option>
                        {fazendas.map(f => (
                          <option key={f.id} value={f.ie_tomador}>{f.nome}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className={`block text-[11px] mb-0.5 ${formaInvalida ? 'text-red-400 font-medium' : 'text-slate-500'}`}>
                        Forma de Pagamento{formaInvalida ? ' — obrigatória' : ''}
                      </label>
                      <select
                        value={extra.formaPagamento}
                        onChange={e => setExtra(nota.id, { formaPagamento: e.target.value })}
                        className={`${inputRow} w-44 ${formaInvalida ? '!border-red-500/50 !bg-red-500/10' : ''}`}
                      >
                        <option value="">Selecionar...</option>
                        {FORMAS_PAGAMENTO.map(f => <option key={f} value={f}>{f}</option>)}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-500 mb-0.5">Vencimento</label>
                      <input
                        type="date"
                        value={extra.vencimento}
                        onChange={e => setExtra(nota.id, { vencimento: e.target.value })}
                        className={inputRow}
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-500 mb-0.5">Pedidos</label>
                      <input
                        type="text"
                        value={extra.pedidos}
                        onChange={e => setExtra(nota.id, { pedidos: e.target.value })}
                        onKeyDown={e => { if (e.key === 'Enter') salvarNota(nota.id) }}
                        placeholder="Nº pedido"
                        className={`${inputRow} w-28`}
                      />
                    </div>

                    <div className="flex-1 min-w-[10rem]">
                      <label className="block text-[11px] text-slate-500 mb-0.5">Observação</label>
                      <input
                        type="text"
                        value={extra.responsavel}
                        onChange={e => setExtra(nota.id, { responsavel: e.target.value })}
                        onKeyDown={e => { if (e.key === 'Enter') salvarNota(nota.id) }}
                        placeholder="Observação"
                        className={`${inputRow} w-full`}
                      />
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => salvarNota(nota.id)}
                        disabled={rs === 'saving' || (!rowChanged && rs !== 'saved')}
                        className={`text-xs px-3 py-1.5 rounded-lg border transition-all whitespace-nowrap
                          ${rs === 'saved'
                            ? 'border-emerald-500/40 text-emerald-400 bg-emerald-500/10'
                            : rowChanged
                              ? 'border-emerald-500/50 text-emerald-400 hover:bg-emerald-500/10'
                              : 'border-slate-700 text-slate-500 cursor-not-allowed'}`}
                      >
                        {rs === 'saving' ? 'Salvando...' : rs === 'saved' ? '✓ Salvo' : 'Salvar'}
                      </button>
                      {rowChanged && rs !== 'saving' && rs !== 'erro' && (
                        <span className="text-[11px] text-amber-400 whitespace-nowrap">Alterações não salvas</span>
                      )}
                      {rs === 'erro' && <span className="text-xs text-red-400 whitespace-nowrap">Erro ao salvar</span>}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {!loading && <Pagination pagina={paginaAtual} totalPaginas={totalPaginas} onChange={setPagina} />}
      </div>

      {/* Modal: cancelar nota */}
      {cancelandoNota && (
        <Modal
          title="Cancelar nota"
          size="max-w-sm"
          onClose={() => setCancelandoNota(null)}
          busy={cancelarLoading}
          footer={<>
            <ModalCancel onClick={() => setCancelandoNota(null)} disabled={cancelarLoading}>Voltar</ModalCancel>
            <ModalConfirm variant="danger" onClick={confirmarCancelar} disabled={cancelarLoading}>
              {cancelarLoading ? 'Movendo...' : 'Confirmar'}
            </ModalConfirm>
          </>}
        >
          <p className="text-slate-400 text-sm mb-5">
            NF <span className="text-white font-medium">{cancelandoNota.numero}</span> será movida para a tela de Canceladas.
          </p>
          <p className="text-xs font-medium text-slate-400 mb-2">Motivo do cancelamento</p>
          <div className="space-y-2">
            {['Cancelamento de NF-e homologado', 'NFS-e de Substituição Gerada'].map(opt => (
              <label key={opt} className="flex items-center gap-2.5 cursor-pointer group">
                <input
                  type="radio"
                  name="cancelar-status"
                  value={opt}
                  checked={cancelarStatus === opt}
                  onChange={() => setCancelarStatus(opt)}
                  className="accent-emerald-500"
                />
                <span className="text-sm text-slate-300 group-hover:text-white transition-colors">{opt}</span>
              </label>
            ))}
          </div>
        </Modal>
      )}

      {/* Modal: excluir notas selecionadas */}
      {confirmandoExclusao && (
        <Modal
          title="Excluir notas"
          size="max-w-sm"
          onClose={() => setConfirmandoExclusao(false)}
          busy={excluindo}
          footer={<>
            <ModalCancel onClick={() => setConfirmandoExclusao(false)} disabled={excluindo} />
            <ModalConfirm variant="danger" onClick={handleExcluir} disabled={excluindo}>
              {excluindo ? 'Excluindo...' : `Excluir ${selecionadas.size} nota(s)`}
            </ModalConfirm>
          </>}
        >
          <p className="text-slate-400 text-sm">
            {selecionadas.size} nota(s) selecionada(s) será(ão) excluída(s) permanentemente do sistema. Essa ação não pode ser desfeita.
          </p>
        </Modal>
      )}
    </div>
  )
}
