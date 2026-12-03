'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { apiFetch, errMsg } from '@/lib/api'
import { formatBRL, lerFiltrosSalvos, salvarFiltros, ultimoDiaDoMes } from '@/lib/format'
import { ErrorBox, SkeletonList } from '@/components/ui/Skeleton'

const FILTROS_STORAGE_KEY = 'dashboard-filtros'

export default function DashboardPage() {
  const { data: session } = useSession()
  const router = useRouter()
  const [protocolos, setProtocolos] = useState<any[]>([])
  const [notasSemProtocolo, setNotasSemProtocolo] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingSemProtocolo, setLoadingSemProtocolo] = useState(true)
  const [erro, setErro] = useState('')

  const mesAtual = new Date().toISOString().slice(0, 7)
  const [filtroMes, setFiltroMes] = useState<string>(() => lerFiltrosSalvos(FILTROS_STORAGE_KEY).filtroMes ?? mesAtual)

  const carregarProtocolos = useCallback(async () => {
    setLoading(true)
    setErro('')
    try {
      setProtocolos(await apiFetch(`/api/protocolo?mes=${filtroMes}`))
    } catch (e) {
      setErro(errMsg(e, 'Erro ao carregar protocolos'))
    } finally {
      setLoading(false)
    }
  }, [filtroMes])

  const carregarSemProtocolo = useCallback(async () => {
    setLoadingSemProtocolo(true)
    try {
      setNotasSemProtocolo(await apiFetch('/api/notas?semProtocolo=true'))
    } catch (e) {
      setErro(errMsg(e, 'Erro ao carregar notas'))
    } finally {
      setLoadingSemProtocolo(false)
    }
  }, [])

  useEffect(() => { carregarProtocolos() }, [carregarProtocolos])
  useEffect(() => { carregarSemProtocolo() }, [carregarSemProtocolo])
  useEffect(() => { salvarFiltros(FILTROS_STORAGE_KEY, { filtroMes }) }, [filtroMes])

  const inicioMes = `${filtroMes}-01`
  const fimMes = ultimoDiaDoMes(filtroMes)
  const aguardandoProtocolo = notasSemProtocolo.filter(n => {
    const dtEmissao = n.dt_emissao?.slice(0, 10) || ''
    return dtEmissao >= inicioMes && dtEmissao <= fimMes
  }).length

  const total = protocolos.length
  const lancadas = protocolos.filter(p => p.concluida).length
  const aguardandoLancamento = total - lancadas
  const pct = total > 0 ? Math.round((lancadas / total) * 100) : 0

  const perfil = (session?.user as any)?.perfil
  const podeVerFiscal = perfil === 'fiscal' || perfil === 'admin'
  const podeVerProtocolar = perfil === 'compras' || perfil === 'admin'

  // Abre a tela de destino com os filtros já aplicados (via filtros persistidos em sessionStorage)
  function irParaProtocolar() {
    const salvo = lerFiltrosSalvos('protocolar-filtros')
    salvarFiltros('protocolar-filtros', {
      ...salvo,
      filtros: {
        numero: '', emissor: '', fazenda: '', responsavel: '',
        dtEmissaoInicio: inicioMes, dtEmissaoFim: fimMes,
      },
      somenteEstornadas: false,
    })
    router.push('/protocolar')
  }

  function irParaFiscal(filtroStatus: 'pendente' | 'concluida') {
    // O Dashboard conta por data de recebimento; a tela de Lançamentos filtra por emissão/vencimento,
    // então limpamos as datas para não esconder notas do status escolhido.
    salvarFiltros('fiscal-filtros', {
      filtroStatus,
      filtros: {
        numero: '', emissor: '', fazenda: '',
        dtEmissaoInicio: '', dtEmissaoFim: '', vencimentoInicio: '', vencimentoFim: '',
      },
    })
    router.push('/fiscal')
  }

  return (
    <div className="p-8 max-w-5xl">
      <div className="mb-8 flex items-end justify-between flex-wrap gap-3">
        <h1 className="text-2xl font-semibold text-white">Olá, {session?.user?.name?.split(' ')[0]} 👋</h1>
        <div className="flex items-center gap-2">
          <input
            type="month"
            value={filtroMes}
            onChange={e => e.target.value && setFiltroMes(e.target.value)}
            className="bg-slate-900 border border-slate-700 text-white text-sm rounded-lg px-3 py-2
                       focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
          />
          {filtroMes !== mesAtual && (
            <button
              onClick={() => setFiltroMes(mesAtual)}
              className="text-xs text-slate-500 hover:text-slate-300 underline"
            >
              Mês atual
            </button>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard
          label="Aguardando protocolo"
          hint="emitidas no mês"
          value={loadingSemProtocolo ? null : aguardandoProtocolo}
          color="amber"
          onClick={podeVerProtocolar ? irParaProtocolar : undefined}
        />
        <StatCard
          label="Protocoladas"
          hint="recebidas no mês"
          value={loading ? null : total}
          color="slate"
        />
        <StatCard
          label="Aguardando lançamento"
          hint="recebidas no mês"
          value={loading ? null : aguardandoLancamento}
          color="blue"
          onClick={podeVerFiscal ? () => irParaFiscal('pendente') : undefined}
        />
        <StatCard
          label="Lançadas"
          hint="recebidas no mês"
          value={loading ? null : lancadas}
          color="emerald"
          onClick={podeVerFiscal ? () => irParaFiscal('concluida') : undefined}
        />
      </div>

      {/* Progress */}
      {!loading && total > 0 && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 mb-8">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-medium text-slate-300">Lançamento das notas protocoladas no mês</span>
            <span className="text-sm font-semibold text-emerald-400">{pct}%</span>
          </div>
          <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full transition-all duration-700"
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="text-xs text-slate-500 mt-2">
            {lancadas} de {total} notas lançadas
          </p>
        </div>
      )}

      {/* Recent */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800">
          <h2 className="text-sm font-semibold text-white">Últimas notas protocoladas</h2>
        </div>
        {erro ? (
          <ErrorBox message={erro} onRetry={() => { carregarProtocolos(); carregarSemProtocolo() }} />
        ) : loading ? (
          <SkeletonList rows={5} />
        ) : protocolos.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-sm">Nenhuma nota protocolada neste mês</div>
        ) : (
          <div className="divide-y divide-slate-800">
            {protocolos.slice(0, 8).map((p: any) => (
              <div key={p.id} className="px-5 py-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <span className="text-sm text-white font-medium">NF {p.numero}</span>
                  <span className="text-slate-500 text-xs ml-2 truncate">{p.emissor_nome}</span>
                </div>
                <div className="flex items-center gap-3 flex-shrink-0">
                  <span className="text-sm text-slate-300">{formatBRL(p.valor)}</span>
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                    p.concluida
                      ? 'bg-emerald-500/10 text-emerald-400'
                      : 'bg-blue-500/10 text-blue-400'
                  }`}>
                    {p.concluida ? 'Lançada' : 'Aguardando lançamento'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

const COLORS: Record<string, string> = {
  slate: 'text-slate-200',
  amber: 'text-amber-400',
  blue: 'text-blue-400',
  emerald: 'text-emerald-400',
}

function StatCard({
  label, hint, value, color, onClick,
}: {
  label: string; hint?: string; value: number | null; color: string; onClick?: () => void
}) {
  const content = (
    <>
      <p className="text-slate-400 text-xs font-medium uppercase tracking-wide">{label}</p>
      {hint && <p className="text-slate-500 text-[11px] mb-2">{hint}</p>}
      {value === null
        ? <div className="h-9 w-14 bg-slate-800 rounded animate-pulse" />
        : <p className={`text-3xl font-bold ${COLORS[color]}`}>{value}</p>}
      {onClick && <p className="text-[11px] text-slate-500 mt-2 group-hover:text-slate-300">Ver notas →</p>}
    </>
  )
  const base = 'bg-slate-900 border border-slate-800 rounded-xl p-5 text-left'
  return onClick ? (
    <button onClick={onClick} className={`${base} group hover:border-slate-600 hover:bg-slate-800/40 transition-all`}>
      {content}
    </button>
  ) : (
    <div className={base}>{content}</div>
  )
}
